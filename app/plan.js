/* Moteur des sorties : enchaînement des horaires, trajets estimés, optimisation, budget, stationnement.
   Fonctions pures (pas de réseau, pas de DOM). Les durées réelles arrivent par `legOf`, fourni par services.js. */
import { hav, uid, clone, norm, addDays } from './util.js';
import { openAt } from './hours.js';

export const CATS = {
  resto: { l: 'Restaurants', one: 'Restaurant', i: 'fork', dur: 75 }, cafe: { l: 'Cafés et douceurs', one: 'Café', i: 'cup', dur: 35 },
  shop: { l: 'Boutiques', one: 'Boutique', i: 'bag', dur: 35 }, culture: { l: 'Culture', one: 'Culture', i: 'culture', dur: 75 },
  balade: { l: 'Balades', one: 'Balade', i: 'tree', dur: 45 }, jeu: { l: 'Jeux', one: 'Jeux', i: 'game', dur: 75 },
  event: { l: 'Événements', one: 'Événement', i: 'ticket', dur: 90 }, parking: { l: 'Parkings', one: 'Parking', i: 'park', dur: 5 },
  lieu: { l: 'Lieux', one: 'Lieu', i: 'pin', dur: 45 }
};
export const SUB = { restaurant: 'Restaurant', fast_food: 'Restauration rapide', cafe: 'Café', ice_cream: 'Glacier', bakery: 'Boulangerie', pastry: 'Pâtisserie', confectionery: 'Confiserie', clothes: 'Vêtements', shoes: 'Chaussures', department_store: 'Grand magasin', mall: 'Centre commercial', furniture: 'Mobilier', interior_decoration: 'Décoration', gift: 'Cadeaux', books: 'Librairie', perfumery: 'Parfumerie', jewelry: 'Bijouterie', toys: 'Jouets', antiques: 'Antiquités', art: "Galerie d'art", music: 'Musique', chocolate: 'Chocolatier', variety_store: 'Bazar', bag: 'Maroquinerie', watches: 'Montres', cosmetics: 'Cosmétiques', games: 'Jeux', video_games: 'Jeux vidéo', houseware: 'Maison', collector: 'Collection', anime: 'Manga et anime', tea: 'Thé', fashion_accessories: 'Accessoires', second_hand: 'Seconde main', sports: 'Sport', stationery: 'Papeterie', lighting: 'Luminaires', museum: 'Musée', gallery: 'Galerie', theatre: 'Théâtre', cinema: 'Cinéma', arts_centre: 'Centre culturel', monument: 'Monument', market: 'Marché', aquarium: 'Aquarium', zoo: 'Zoo', theme_park: "Parc d'attractions", bowling_alley: 'Bowling', amusement_arcade: "Salle d'arcade", escape_game: 'Escape game', ice_rink: 'Patinoire', miniature_golf: 'Mini-golf', viewpoint: 'Point de vue', park: 'Parc', garden: 'Jardin', passage: 'Passage couvert', concert: 'Concert', expo: 'Exposition' };
/* À l'abri de la pluie : musées, passages couverts, magasins… Un monument peut être dehors : on ne l'affirme pas. */
export const INDOOR = new Set(['museum', 'gallery', 'theatre', 'cinema', 'arts_centre', 'aquarium', 'bowling_alley', 'amusement_arcade', 'escape_game', 'passage', 'department_store', 'mall', 'restaurant', 'cafe', 'books']);

export const WALK_MPM = 75;
export const estimate = (a, b, mode) => {
  const d = hav(a, b);
  if (mode === 'walk') return { mode, min: Math.max(1, Math.round(d * 1.3 / WALK_MPM)), dist: Math.round(d * 1.3), src: 'est' };
  if (mode === 'bike') return { mode, min: Math.max(2, Math.round(d * 1.35 / 220) + 2), dist: Math.round(d * 1.35), src: 'est' };
  if (mode === 'car') return { mode, min: Math.round(d > 12000 ? 8 + d * 1.25 / 1000 : 5 + d * 1.4 / 300), dist: Math.round(d * 1.3), src: 'est' };
  return { mode: 'transit', min: Math.round(d > 12000 ? 20 + d / 1000 : 12 + d * 3 / 1000), dist: Math.round(d), src: 'est' };
};

/* Mode de déplacement vers une étape : choix explicite, sinon préférences. */
export function legMode(prev, st, outing, prof) {
  if (st.tm) return st.tm;
  if (!prev || !prev.ll || !st.ll) return 'walk';
  if (st.kind === 'parking') return 'car';
  if (prev.kind === 'depart') return outing.mode === 'transit' ? 'transit' : outing.mode === 'bike' ? 'bike' : 'car';
  const w = hav(prev.ll, st.ll) * 1.3 / WALK_MPM;
  return w <= (prof.maxWalk || 18) ? 'walk' : 'transit';
}
/* Marge de circulation : hypothèse de l'utilisateur (réglable), jamais présentée comme du trafic réel. */
export function trafficMargin(min, iso, at, prof) {
  if (prof.margin === 0) return 0;
  const wd = new Date(iso + 'T12:00:00Z').getUTCDay(), h = ((at % 1440) + 1440) % 1440 / 60, week = wd >= 1 && wd <= 5;
  const peak = week && ((h >= 7 && h < 10) || (h >= 16 && h < 20));
  return Math.round(min * (peak ? prof.margin / 100 : prof.margin / 250));
}

/* Déroulé d'une journée. t = heure imposée (minutes) ou null = à la suite. */
export function schedule(outing, di, prof, legOf = null) {
  const day = outing.days[di], items = []; let cur = null, prev = null;
  for (const st of day.steps) {
    let leg = null;
    if (prev && prev.ll && st.ll && hav(prev.ll, st.ll) > 15) {
      const mode = legMode(prev, st, outing, prof);
      leg = { ...((legOf && legOf(prev.ll, st.ll, mode, day.date, cur)) || estimate(prev.ll, st.ll, mode)) };
      if (mode === 'car' && leg.src !== 'live') { leg.margin = trafficMargin(leg.min, day.date, cur ?? 0, prof); leg.total = leg.min + leg.margin; } else leg.total = leg.min;
    }
    const arrive = cur === null ? (st.t ?? day.start ?? 600) : cur + (leg ? leg.total : 0);
    const late = st.t != null && arrive > st.t + 4 ? arrive - st.t : 0;
    const at = st.t != null && !late ? Math.max(st.t, 0) : arrive;
    const wait = !late && st.t != null && cur !== null ? Math.max(0, at - arrive) : 0;
    const dur = st.kind === 'depart' ? 0 : st.dur ?? 45, end = at + dur;
    const it = { st, leg, at, end, wait, late, arrive };
    if (st.o && st.kind !== 'depart' && st.kind !== 'parking' && st.kind !== 'retour') {
      const o = openAt(st.o, day.date, at);
      if (o) { it.hours = o; if (!o.open) it.closed = true; else if (o.until < end) it.closes = o.until; }
    }
    items.push(it); cur = end; if (st.ll) prev = st;
  }
  const first = items[0], last = items[items.length - 1];
  let home = null;
  if (last && last.st.ll && outing.home && hav(last.st.ll, outing.home) > 300 && last.st.kind === 'retour') {
    const mode = outing.mode === 'transit' ? 'transit' : 'car', l = { ...((legOf && legOf(last.st.ll, outing.home, mode, day.date, last.end)) || estimate(last.st.ll, outing.home, mode)) };
    l.margin = mode === 'car' && l.src !== 'live' ? trafficMargin(l.min, day.date, last.end, prof) : 0; l.total = l.min + l.margin;
    home = { leg: l, at: last.end + l.total };
  }
  const walk = items.reduce((s, i) => s + (i.leg && i.leg.mode === 'walk' ? i.leg.dist : 0), 0);
  return { items, start: first ? first.at : null, end: last ? last.end : null, home, walk, travel: items.reduce((s, i) => s + (i.leg ? i.leg.total : 0), 0), wait: items.reduce((s, i) => s + i.wait, 0) };
}
/* Heure de départ conseillée pour tenir le premier rendez-vous fixe. */
export function leaveBy(sch) {
  const i = sch.items.findIndex((x, k) => k > 0 && x.st.t != null); if (i < 1 || sch.items[0].st.kind !== 'depart') return null;
  let t = sch.items[i].st.t; for (let k = i; k > 0; k--) { t -= sch.items[k].leg ? sch.items[k].leg.total : 0; if (k > 1) t -= sch.items[k - 1].st.dur ?? 45; }
  return t;
}

/* ---------- Stationnement : grilles tarifaires de la Ville de Paris ---------- */
/* pts = [[minutes, prix]…] croissants. Entre deux paliers, interpolation arrondie au quart d'heure entamé. */
export function parkCost(pts, min) {
  if (!pts || !pts.length || !(min > 0)) return null;
  const m = Math.ceil(min / 15) * 15, last = pts[pts.length - 1];
  if (last[0] >= 1440 && m > 1440) return Math.round((Math.floor(m / 1440) * last[1] + (m % 1440 ? parkCost(pts, m % 1440) : 0)) * 100) / 100;
  if (m <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (m <= pts[i][0]) { const [a, pa] = pts[i - 1], [b, pb] = pts[i]; return Math.round((pa + (pb - pa) * (m - a) / (b - a)) * 100) / 100; }
  return last[1];
}
/* Temps pendant lequel la voiture reste au parking. */
export function parkedFor(sch) {
  const a = sch.items.find(i => i.st.kind === 'parking'); if (!a) return 0;
  const z = [...sch.items].reverse().find(i => i.st.kind === 'retour') || sch.items[sch.items.length - 1];
  return Math.max(0, z.end - a.at);
}

/* ---------- Budget ---------- */
export function budget(outing, prof, parkings = [], legOf = null) {
  const n = outing.people || 1, rows = []; let known = 0, est = 0;
  outing.days.forEach((d, di) => {
    const sch = schedule(outing, di, prof, legOf);
    d.steps.forEach(s => {
      if (s.skip) return;
      if (s.cost != null) { const v = s.costAll ? s.cost : s.cost * n; if (v) rows.push({ l: s.name, v, k: s.costEst ? 'est' : 'ok', id: s.id }); }
      else if (s.kind === 'parking') { const p = parkings.find(x => x.id === s.pid), c = p && parkCost(p.g, parkedFor(sch)); if (c != null) rows.push({ l: s.name, v: c, k: 'est', id: s.id }); }
      else if (s.cat === 'resto' && prof.budgetMeal) rows.push({ l: s.name, v: prof.budgetMeal * n, k: 'est', id: s.id, meal: 1 });
    });
    if (prof.ticket) { const t = sch.items.filter(i => i.leg && i.leg.mode === 'transit').length; if (t) rows.push({ l: t > 1 ? `${t} trajets en métro` : 'Trajet en métro', v: t * prof.ticket * n, k: 'est' }); }
  });
  rows.forEach(r => { r.k === 'ok' ? known += r.v : est += r.v; });
  return { rows, known, est, total: known + est, people: n };
}

/* ---------- Optimisation de l'ordre des étapes ---------- */
/* Les étapes à heure imposée gardent leur heure ; les extrémités (départ, parking, retour) ne bougent pas. */
export function optimize(outing, di, prof, matrix = null) {
  const day = outing.days[di], S = day.steps;
  let a = 0; while (a < S.length && (S[a].kind === 'depart' || S[a].kind === 'parking' || S[a].done)) a++;
  let b = S.length; while (b > a && S[b - 1].kind === 'retour') b--;
  const mid = S.slice(a, b), n = mid.length; if (n < 2) return { steps: S, gain: 0, changed: false };
  const legOf = matrix ? (p, q, mode) => { const v = matrix(p, q); return mode === 'walk' && v ? v : null; } : null;
  const score = arr => {
    const sch = schedule({ ...outing, days: outing.days.map((d, i) => i === di ? { ...d, steps: [...S.slice(0, a), ...arr, ...S.slice(b)] } : d) }, di, prof, legOf);
    let c = sch.travel + sch.wait * .6;
    for (const it of sch.items) {
      if (it.late) c += 60 + it.late * 4;
      if (it.closed) c += 180; else if (it.closes) c += Math.min(60, it.end - it.closes);
      if (it.st.cat === 'resto' && it.st.t == null) { const m = it.at % 1440, off = Math.min(...[[705, 840], [1125, 1290]].map(([x, y]) => m < x ? x - m : m > y ? m - y : 0)); c += Math.min(120, off) * .8; }
    }
    return { c, travel: sch.travel };
  };
  const base = score(mid); let best = mid, bs = base;
  if (n <= 7) {
    const p = mid.slice(), c = Array(n).fill(0); let i = 0;
    while (i < n) { if (c[i] < i) { const k = i % 2 ? c[i] : 0; [p[k], p[i]] = [p[i], p[k]]; const s = score(p); if (s.c < bs.c - .01) { bs = s; best = p.slice(); } c[i]++; i = 0; } else { c[i] = 0; i++; } }
  } else {
    let imp = true, guard = 0;
    while (imp && guard++ < 12) {
      imp = false;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j) {
        const q = best.slice(), [x] = q.splice(i, 1); q.splice(j, 0, x); const s = score(q); if (s.c < bs.c - .01) { best = q; bs = s; imp = true; }
        if (i < j) { const r = best.slice(0, i).concat(best.slice(i, j + 1).reverse(), best.slice(j + 1)), t = score(r); if (t.c < bs.c - .01) { best = r; bs = t; imp = true; } }
      }
    }
  }
  return { steps: [...S.slice(0, a), ...best, ...S.slice(b)], gain: Math.round(base.travel - bs.travel), better: Math.round(base.c - bs.c), changed: best.some((x, i) => x !== mid[i]) };
}

/* ---------- Fabrique ---------- */
export const newOuting = (o = {}) => ({ id: uid('s'), title: 'Nouvelle sortie', photo: null, people: 2, mode: 'car', home: null, draft: true, todo: [], ...o, days: o.days || [{ date: o.date, start: 600, steps: [] }], created: Date.now(), updated: Date.now() });
export const stepFromPlace = (p, extra = {}) => ({ id: uid('e'), kind: p.c === 'parking' ? 'parking' : 'place', pid: p.id, name: p.n, sub: p.sub || '', cat: p.c || 'lieu', ll: p.ll || null, t: null, dur: (CATS[p.c] || CATS.lieu).dur, o: p.o || null, w: p.w || null, p: p.p || null, a: p.a || null, im: p.im || null, h: p.h || 0, ...extra });
export function duplicate(o, date) {
  const c = clone(o); c.id = uid('s'); c.draft = true; c.created = c.updated = Date.now(); c.title = /copie/i.test(o.title) ? o.title : `${o.title} (copie)`;
  delete c.seed; const d0 = o.days[0].date;
  c.days.forEach((d, i) => { d.date = date ? addDays(date, i) : null; if (!date && d0) d.date = null; d.steps.forEach(s => { s.id = uid('e'); delete s.done; delete s.skip; delete s.spent; delete s.doneAt; }); });
  c.todo = (c.todo || []).map(t => ({ ...t, d: false })); return c;
}
/* prévue / en cours / terminée / brouillon */
export function status(o, now) {
  const d = o.days.map(x => x.date).filter(Boolean).sort(); if (!d.length) return 'draft';
  const last = d[d.length - 1], end = Math.max(...o.days.filter(x => x.date === last).flatMap(x => x.steps.map(s => (s.t ?? 0) + (s.dur || 0))), 0);
  if (now.date > last) { if (addDays(last, 1) === now.date && end > 1440 && now.min < end - 1440 + 60) return 'live'; return 'done'; }
  if (o.closed) return 'done';
  if (o.draft && !o.days.some(x => x.steps.some(s => s.kind === 'place'))) return 'draft';
  return now.date >= d[0] ? 'live' : 'next';
}
export const curDay = (o, now) => { const i = o.days.findIndex(d => d.date === now.date); if (i >= 0) return i; const y = o.days.findIndex(d => d.date && addDays(d.date, 1) === now.date); return y >= 0 && now.min < 360 ? y : 0; };
export const matchName = (s, q) => norm(s).includes(norm(q));
