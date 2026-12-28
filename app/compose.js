/* Assistant embarqué : comprend une envie écrite en français, compose une sortie avec de vrais lieux, modifie une sortie.
   Tout se passe sur le téléphone, sans compte ni clé. */
import { norm, hav, today, nowMin, addDays, weekday, parseT, fmtT, fmtDur, fmtDate, fmtDay, relDate, euro, uid, cap, arrName, clone } from './util.js';
import { CATS, SUB, INDOOR, schedule, stepFromPlace, newOuting, parkCost, parkedFor } from './plan.js';
import { openAt } from './hours.js';
import * as D from './data.js';
import * as N from './services.js';

const DAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const MOODS = [
  ['culture', /musee|expo|culture|monument|histoire|visite|\bart\b/], ['balade', /balade|promen|marcher|parc|jardin|passage|\bvue\b|flaner|photo/], ['shop', /shopping|boutique|magasin|acheter|smiski|deco|mobilier/],
  ['cafe', /cafe|gouter|patisserie|dessert|coffee|brunch|glace\b|chocolat/], ['resto', /resto|restaurant|manger|dejeuner|diner|burger|entrecote/], ['jeu', /jeu|arcade|bowling|escape|patin|amus|fun/]
];
const spoken = t => t.replace(/\bminuit\b/gi, '0h00').replace(/(apr[èe]s[- ])?\bmidi\b/gi, (m, a) => a ? m : '12h00').replace(/(\d{1,2})\s*heures?(?:\s+et\s+(demie?|quart))?(?:\s*(\d{1,2})\b)?/gi, (m, h, f, mn) => h + 'h' + (f ? (/quart/i.test(f) ? '15' : '30') : mn ? mn.padStart(2, '0') : '00')).replace(/[.!]+\s*$/, '').trim();
export const clean = spoken;

export function parseDate(t, ref = today()) {
  t = norm(t); let m;
  if (/apres[- ]demain/.test(t)) return addDays(ref, 2); if (/\bdemain\b/.test(t)) return addDays(ref, 1); if (/aujourd|ce soir|cet aprem|cet apres|maintenant|ce matin/.test(t)) return ref;
  if ((m = new RegExp(`\\b(\\d{1,2})(?:er)?\\s+(${MONTHS.join('|')})(?:\\s+(20\\d\\d))?`).exec(t))) { const mk = y => `${y}-${String(MONTHS.indexOf(m[2]) + 1).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`; let d = mk(m[3] || ref.slice(0, 4)); if (!m[3] && d < ref) d = mk(+ref.slice(0, 4) + 1); return isNaN(Date.parse(d)) ? null : d; }
  if (/week[- ]?end/.test(t)) return addDays(ref, (5 - weekday(ref) + 7) % 7);
  const i = DAYS.findIndex(d => new RegExp(`\\b${d}\\b`).test(t)); if (i >= 0) { let n = (i - weekday(ref) + 7) % 7; if (!n && /prochain/.test(t)) n = 7; return addDays(ref, n); }
  return null;
}
export function parseWish(text, prof) {
  const t = norm(spoken(text)), r = { text, moods: [] }; let m;
  r.date = parseDate(t); const zs = D.ZONES.map(z => { const p = Math.min(...z.k.map(k => { const i = t.search(new RegExp(`\\b${k}\\b`)); return i < 0 ? 1e9 : i; })); return [p, z]; }).filter(x => x[0] < 1e9).sort((a, b) => a[0] - b[0]);
  if (zs[0]) r.zone = zs[0][1]; else if ((m = /\b(\d{1,2})\s*(?:er|e|eme)\b(?!\s*etape)/.exec(t)) && +m[1] <= 20) { const c = D.all('culture').filter(p => p.ar === +m[1]); if (c.length) r.zone = { n: `${arrName(+m[1])} arrondissement`, ll: [c.reduce((s, p) => s + p.ll[0], 0) / c.length, c.reduce((s, p) => s + p.ll[1], 0) / c.length], r: 900 }; }
  if ((m = /(?:de|entre|des)\s*(\d{1,2}\s*[h:]\s*\d{0,2})\s*(?:a|et|jusqu'a)\s*(\d{1,2}\s*[h:]\s*\d{0,2})/.exec(t))) { r.start = parseT(m[1]); r.end = parseT(m[2]); }
  else { if ((m = /(?:a partir de|des|vers|a|depart)\s*(\d{1,2}\s*[h:]\s*\d{0,2})/.exec(t))) r.start = parseT(m[1]); if ((m = /jusqu'a\s*(\d{1,2}\s*[h:]\s*\d{0,2})/.exec(t))) { r.end = parseT(m[1]); if (r.start === r.end) r.start = null; } }
  if (/\bsoir(ee)?\b|\bnuit\b/.test(t)) { r.part = 'soir'; r.start ??= 1110; r.end ??= 1380; } else if (/apres[- ]midi|aprem/.test(t)) { r.start ??= 840; r.end ??= 1140; } else if (/\bmatin/.test(t)) { r.start ??= 570; r.end ??= 780; } else if (/journee/.test(t)) { r.start ??= 630; r.end ??= 1230; }
  if ((m = /(\d)\s*(?:h|heures)\s*(?:de|sur place|max)/.exec(t)) && r.start == null) r.len = +m[1] * 60;
  if (r.end != null && r.start != null && r.end <= r.start) r.end += 1440;
  for (const [k, re] of MOODS) if (re.test(t)) r.moods.push(k);
  if (/romantique|amoureux|en couple|copine|copain/.test(t)) { r.people = 2; if (!r.moods.length) r.moods = ['balade', 'cafe', 'resto']; }
  if ((m = /\b(?:a|pour|on est|nous sommes)\s*(\d{1,2}|deux|trois|quatre|cinq)\s*(?:personnes|pers|potes|amis)?\b(?!\s*(?:h|:|€|euros|min))/.exec(t))) { const n = { deux: 2, trois: 3, quatre: 4, cinq: 5 }[m[1]] || +m[1]; if (n > 0 && n < 13) r.people = n; } if (/\bseul\b/.test(t)) r.people = 1;
  if ((m = /(\d{2,4})\s*(?:€|euros?)/.exec(t))) r.budget = +m[1];
  if (/halal/.test(t)) r.halal = true; if (/\babri|couvert|pluie|pleut|interieur|au chaud/.test(t)) r.indoor = true; if (/gratuit|sans depenser|pas cher/.test(t)) r.cheap = true;
  r.mode = /sans voiture|en metro|en rer|transports?/.test(t) ? 'transit' : /a velo|velib/.test(t) ? 'bike' : null; r.halal ??= prof.halal; return r;
}

/* ---------- Choix du parking ---------- */
export function rankParkings(ll, min, prof, { sort = 'mix', max = 1800 } = {}) {
  return D.PARKINGS.map(p => { const d = hav(p.ll, ll) * 1.25; return { p, d, walk: Math.max(1, Math.round(d / 75)), cost: parkCost(p.g, min), a4: p.a4 ?? null, low: !!(prof.carHeight && p.hm && p.hm < prof.carHeight + 5) }; })
    .filter(x => x.d < max).sort((a, b) => (a.low - b.low) || (sort === 'prix' ? a.cost - b.cost || a.d - b.d : sort === 'distance' ? a.d - b.d : sort === 'a4' ? (a.a4 ?? 99) - (b.a4 ?? 99) : (a.cost + a.walk * 1.1 + (a.a4 ?? 20) * .4) - (b.cost + b.walk * 1.1 + (b.a4 ?? 20) * .4)));
}
const h32 = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296; };
const durOf = p => p.s === 'monument' ? 25 : p.s === 'passage' || p.s === 'viewpoint' ? 20 : p.s === 'cinema' || p.s === 'theatre' ? 120 : p.s === 'gallery' ? 30 : (CATS[p.c] || CATS.lieu).dur;

const isChurch = p => /^(eglise|chapelle|cathedrale|basilique|temple|paroisse|synagogue|mosquee)/.test(p.key || norm(p.n)), CHAIN = /^(starbucks|mcdonald|columbus|pret a manger|paul$|brioche doree|costa|kfc|burger king|quick|subway|five guys|class'croute|la croissanterie|domino)/;
/* Le meilleur lieu d'un type, autour d'un point, à une heure donnée. */
export function pick(c, at, ll, ctx) {
  const { iso, used, seed = 0, halal, indoor, dark, center, radius, cheap } = ctx; let best = null, top = -1e9;
  for (const p of D.all(c)) {
    if (used.has(p.id) || Math.abs(p.ll[0] - center[0]) > .02) continue; const dc = hav(p.ll, center); if (dc > radius * 1.25) continue;
    if (c === 'culture' && ['cinema', 'theatre'].includes(p.s) && !ctx.shows) continue; if (c === 'cafe' && p.s === 'bakery') continue; if (c === 'shop' && ctx.shopSub && !ctx.shopSub.has(p.s)) continue;
    if (indoor && (c === 'culture' || c === 'balade') && !INDOOR.has(p.s)) continue; if (dark && (p.s === 'park' || p.s === 'garden')) continue;
    const dur = durOf(p), o = openAt(p.o, iso, at); if (o && (!o.open || o.until < at + Math.min(dur, 40))) continue;
    if (c === 'resto' && p.s === 'fast_food' && !ctx.fast) continue; if (c === 'resto' && halal && ctx.strictHalal && !p.h) continue;
    const church = isChurch(p); if (dark && church) continue;
    let s = -hav(p.ll, ll) / 55 + Math.min(34, (p.sl || 0) * .9) + (p.im ? 6 : 0) + (p.w ? 4 : 0) + (o ? 7 : c === 'balade' || p.s === 'monument' ? 2 : -9) + h32(p.id + seed) * (seed ? 26 : 9);
    if (cheap && !p.free && c === 'culture' && p.s !== 'monument') s -= 14; if (p.t && !indoor && c === 'cafe') s += 2; s -= 16 * (ctx.kinds?.[p.s] || 0) + (church ? 8 + 30 * (ctx.kinds?.church || 0) : 0); if (ctx.museum && p.s === 'museum') s += 34; if (CHAIN.test(p.key || '')) s -= 45; if (ctx.word && (p.key || '').includes(ctx.word)) s += 60; if (s > top) { top = s; best = p; }
  }
  return best;
}
/* Compose une sortie complète. Renvoie { outing, notes[] }. */
export async function compose(w, prof, seed = 0) {
  await Promise.all([D.ready('food'), w.moods.includes('shop') ? D.ready('shop') : 0]);
  const notes = [], now = nowMin(); let iso = w.date || today(); let start = w.start ?? (iso === today() ? Math.max(600, Math.ceil((now + 75) / 15) * 15) : 840); if (iso === today() && !w.date && start > 1260) { iso = addDays(iso, 1); start = w.start ?? 840; }
  const end = w.end ?? (w.len ? start + w.len : Math.min(start + 330, 1410)), zone = w.zone || D.ZONES[Math.floor(h32(iso + seed) * 8)], wet = N.rainy(iso, start, end), indoor = w.indoor || !!wet;
  if (wet && !w.indoor) notes.push('Pluie probable : je privilégie les lieux couverts.'); if (wet === null) notes.push("La météo n'est pas encore connue pour cette date.");
  let moods = w.moods.filter(m => m !== 'resto' && m !== 'cafe'); if (!moods.length) moods = indoor ? ['culture', 'balade'] : ['balade', 'culture'];
  const wantCafe = w.moods.includes('cafe') || !w.moods.length, wantResto = w.moods.includes('resto') || !w.moods.length || end - start > 240, set = N.weather().data?.days[iso]?.set, sunset = set ? parseT(set) : 1080;
  const ctx = { iso, used: new Set(), seed, halal: w.halal, strictHalal: w.halal, indoor, center: zone.ll, radius: zone.r, cheap: w.cheap, kinds: {}, museum: /musee/.test(norm(w.text)) }, maxP = Math.min(7, Math.max(2, Math.round((end - start) / 65)));
  const mode = w.mode || 'car', people = w.people || prof.people, steps = []; let pos = zone.ll, t = start, i = 0, meals = 0, cafe = false, lastRest = null;
  if (mode === 'car') { const r = rankParkings(zone.ll, end - start, prof); const b = r[0]; if (b) { steps.push(stepFromPlace(b.p, { t: start, dur: 5, sub: b.p.op })); pos = b.p.ll; t += 5; } else notes.push('Pas de parking public référencé tout près : à choisir dans Mobilité.'); }
  while (t < end - 20 && ctx.used.size < maxP) {
    const lunch = t >= 705 && t <= 825 && meals < 1, dinner = t >= 1125 && t <= 1275 && lastRest !== 'd'; let c = null;
    if (wantResto && (lunch || dinner)) c = 'resto'; else if (wantCafe && !cafe && t >= (start > 1140 ? 1260 : 900) && t < 1320 && steps.length > 1) c = 'cafe'; else c = moods[i++ % moods.length];
    let p = null, e = null;
    if (c === 'resto') { p = pick(c, t + 8, pos, ctx); if (!p && w.halal) { ctx.radius = zone.r * 2; p = pick(c, t + 12, pos, ctx); ctx.radius = zone.r; } if (!p && w.halal) { ctx.fast = true; p = pick(c, t + 8, pos, ctx); ctx.fast = false; } if (!p && w.halal) { ctx.strictHalal = false; p = pick(c, t + 8, pos, ctx); if (p) notes.push(`Aucun restaurant signalé halal et ouvert à cette heure dans le secteur : ${p.n} est à vérifier.`); } if (dinner) lastRest = 'd'; if (lunch) meals++; if (p?.h) e = { note: 'Signalé halal sur OpenStreetMap, à confirmer sur place.' }; }
    else { ctx.dark = t > sunset - 20; p = pick(c, t + 8, pos, ctx); if (c === 'cafe') cafe = true; }
    if (!p && c !== 'resto' && c !== 'cafe') for (const alt of ['culture', 'balade', 'jeu', 'cafe']) { p = pick(alt, t + 8, pos, ctx); if (p) break; }
    if (!p) { if (c === 'resto' || c === 'cafe') continue; break; }
    if (t + Math.min(durOf(p), 60) > end + 25 && ctx.used.size > 1) break;
    ctx.used.add(p.id); ctx.kinds[p.s] = (ctx.kinds[p.s] || 0) + 1; if (isChurch(p)) ctx.kinds.church = (ctx.kinds.church || 0) + 1; const st = stepFromPlace(p, { dur: durOf(p), sub: D.describe(p), ...e }); steps.push(st); const go = Math.max(2, Math.round(hav(pos, p.ll) * 1.3 / 75)); t += go + st.dur + (c === 'resto' || c === 'cafe' ? 0 : 8); pos = p.ll;
  }
  if (mode === 'car' && steps[0]?.kind === 'parking') steps.push({ ...clone(steps[0]), id: uid('e'), kind: 'retour', name: 'Retour à la voiture', sub: steps[0].name, t: null, dur: 5, pid: undefined, cat: 'lieu', o: null });
  const o = newOuting({ title: `${zone.n}, ${iso === today() ? (start >= 1080 ? 'ce soir' : "aujourd'hui") : fmtDay(iso)}`, date: iso, home: prof.home.ll, mode, people, draft: false, days: [{ date: iso, start, steps }], budgetMax: w.budget || null });
  if (mode !== 'car') { o.days[0].steps.unshift({ id: uid('e'), kind: 'depart', name: `Départ de ${prof.home.name}`, sub: '', ll: prof.home.ll, t: start - 60, dur: 0 }); }
  if (steps.filter(s => s.kind === 'place').length < 2) notes.push('Peu de lieux ouverts sur ce créneau, élargis les horaires ou change de quartier.');
  return { outing: o, notes, zone, iso };
}
export function summary(o, prof) {
  const s = schedule(o, 0, prof, N.legOf), pl = o.days[0].steps.filter(x => x.kind === 'place'); return { from: fmtT(s.start), to: fmtT(s.end), n: pl.length, names: pl.map(x => x.name), walk: s.walk };
}

/* ---------- Modifier une sortie en écrivant ---------- */
const STOP = new Set(['le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'au', 'aux', 'chez', 'a', 'l', 'd', 'et', 'heure', 'min', 'minutes', 'mn', 'decale', 'retard', 'avance', 'supprime', 'mets', 'deplace', 'place', 'autre', 'chose', 'par', 'pour', 'plus', 'tard', 'tot']);
const words = s => norm(s).split(/[^a-z0-9]+/).filter(w => w.length > 1 && !STOP.has(w));
const ALIAS = { diner: ['resto', 1], dejeuner: ['resto', 0], resto: ['resto', 0], restaurant: ['resto', 0], repas: ['resto', 0], cafe: ['cafe', 0], gouter: ['cafe', 0], musee: ['culture', 0], boutique: ['shop', 0], parking: ['parking', 0], balade: ['balade', 0] };
export function findStep(steps, txt) {
  let best = null, top = 0; const w = words(txt);
  steps.forEach(s => { const n = words(`${s.name} ${s.sub || ''}`); let k = 0; for (const x of w) { if (n.includes(x)) k += 2; const a = ALIAS[x]; if (a && (s.cat === a[0] || s.kind === a[0])) k += 3 + (a[1] && (s.t ?? 1200) > 1050 ? 1 : 0); if (x === s.kind) k += 3; } if (k > top) { top = k; best = s; } }); return best;
}
const HOUR = /(\d{1,2}\s*[h:]\s*(?:\d{2})?)(?![a-z0-9])/i;
export const late = (t, start) => t != null && start >= 600 && t < 300 ? t + 1440 : t;
/* -> { msg, fn(outing) } à appliquer, { ask, opts } pour proposer, ou null si ce n'est pas une modification. */
export async function command(text, o, di, prof) {
  const t = norm(spoken(text)).replace(/'/g, ' '), hm = HOUR.exec(spoken(text)), S = o.days[di].steps, sch = schedule(o, di, prof, N.legOf), atOf = s => sch.items.find(i => i.st.id === s.id)?.at ?? 0; let m;
  const st0 = x => x.days[di].steps, find = (x, s) => st0(x).find(y => y.id === s.id);
  if (/\b(optimise|meilleur ordre|reorganise|raccourci)/.test(t)) return { act: 'optimize' };
  const vague = /\b(autre chose|une? autre|d autres?|propose|idees?|a la place)\b/.test(t) || (/\b(remplace|change)\b/.test(t) && !/\b(par|pour)\b/.test(t));
  if (vague && !hm) { const s = findStep(S.filter(x => x.kind === 'place'), t); if (!s) return S.some(x => x.kind === 'place') && /place|remplace|change|autre/.test(t) ? { msg: 'Quelle étape veux-tu changer ? Par exemple « autre chose à la place du musée ».' } : null; return { swap: s.id, msg: `À la place de ${s.name}, vers ${fmtT(atOf(s))} :`, opts: alternatives(s, atOf(s), o.days[di].date, S, prof) }; }
  if ((m = /\b(decale|retard|avance|retarde)\b.*?(\d{1,3})\s*(h\b|min|mn|minutes)?/.exec(t) || /()(\d{1,3})\s*(h\b|min\w*|mn)\s*(?:de|en)\s*(?:retard|avance)\b/.exec(t)) && !(hm && !/^\d+\s*h$/.test(hm[1].trim()))) { const n = (/\bavance/.test(t) ? -1 : 1) * +m[2] * (m[3] === 'h' ? 60 : 1), s = findStep(S, t.replace(m[0], ' ')) || S.find(x => !x.done && !x.skip) || S[0]; return s && { msg: `${s.name} et la suite ${n > 0 ? 'reculés' : 'avancés'} de ${fmtDur(Math.abs(n))}.`, flash: s.id, fn: x => shift(x, di, s.id, n, atOf(s)) }; }
  if (/^(supprime|enleve|retire|vire|annule)\b/.test(t)) { const s = findStep(S, t); return s ? { msg: `${s.name} retiré.`, fn: x => { x.days[di].steps = st0(x).filter(y => y.id !== s.id); } } : { msg: 'Je ne trouve pas cette étape dans la sortie.' }; }
  if ((m = /^\s*(?:remplace|change)\s+(.+?)\s+(?:par|pour)\s+(.+)$/i.exec(spoken(text)))) { const s = findStep(S, m[1]); if (!s) return { msg: "Je ne trouve pas l'étape à remplacer." }; if (parseT(m[2]) != null) return { msg: `${s.name} à ${fmtT(parseT(m[2]))}.`, flash: s.id, fn: x => { find(x, s).t = late(parseT(m[2]), sch.start); } }; const p = await findPlace(m[2], s.ll); return p ? { msg: `${s.name} remplacé par ${p.n}.`, flash: s.id, fn: x => swap(find(x, s), p) } : { msg: `Je ne trouve pas « ${m[2]} » à Paris. Essaie avec l'adresse.` }; }
  if (/^(ajoute|rajoute)\b/.test(t)) { const q = spoken(text).replace(/^\s*r?ajoute[rz]?\s+/i, '').replace(hm ? hm[0] : '\0', '').replace(/\s+(à|a|vers)\s*$/i, '').replace(/^(un|une|le|la|les|du|des)\s+/i, '').trim(), at = hm ? late(parseT(hm[1]), sch.start) : null, last = [...S].reverse().find(x => x.ll && x.kind !== 'retour'); const cat = Object.entries(ALIAS).find(([k]) => norm(q) === k); const p = cat ? pick(cat[1][0], at ?? sch.end ?? 900, last?.ll || D.ZONES[0].ll, { iso: o.days[di].date || today(), used: new Set(S.map(x => x.pid)), halal: prof.halal, strictHalal: prof.halal, center: last?.ll || D.ZONES[0].ll, radius: 1200 }) : await findPlace(q, last?.ll); if (!p) return { msg: `Je ne trouve pas « ${q} » à Paris. Essaie avec l'adresse.` }; const s = stepFromPlace(p, { t: at, sub: D.describe(p) }); return { msg: `${p.n} ajouté${at != null ? ' à ' + fmtT(at) : ''}.`, flash: s.id, fn: x => insert(x, di, s, prof) }; }
  if (hm && parseT(hm[1]) != null) { const s = findStep(S, t.replace(norm(hm[0]), ' ')); if (!s) return null; const v = late(parseT(hm[1]), sch.start); return { msg: `${s.name} à ${fmtT(v)}.`, flash: s.id, fn: x => { find(x, s).t = v; sortByTime(x, di, prof); } }; }
  return null;
}
export function shift(x, di, id, n, at) { const S = x.days[di].steps, i = S.findIndex(s => s.id === id); if (i < 0) return; if (S[i].t == null) S[i].t = at; for (let k = i; k < S.length; k++) if (S[k].t != null) S[k].t += n; if (i === 0) x.days[di].start = S[0].t; }
export function swap(s, p) { const keep = { id: s.id, t: s.t, kind: s.kind === 'parking' ? 'parking' : 'place' }; for (const k of Object.keys(s)) delete s[k]; Object.assign(s, stepFromPlace(p, { sub: D.describe(p), dur: durOf(p) }), keep); }
/* Insère avant le retour, à la bonne heure si elle est imposée. */
export function insert(x, di, s, prof) { const S = x.days[di].steps; let i = S.length; while (i > 0 && S[i - 1].kind === 'retour') i--; if (s.kind === 'parking') { i = S.findIndex(y => y.kind !== 'depart'); if (i < 0) i = S.length; } else if (s.t != null) { const sch = schedule(x, di, prof); const k = sch.items.findIndex(it => it.st.kind !== 'depart' && it.st.kind !== 'parking' && it.at > s.t); if (k >= 0) i = Math.min(i, k); } S.splice(i, 0, s); }
function sortByTime(x, di, prof) { const sch = schedule(x, di, prof), at = new Map(sch.items.map(i => [i.st.id, i.st.t ?? i.arrive])), S = x.days[di].steps, r = s => s.kind === 'depart' ? -2 : s.kind === 'parking' ? -1 : s.kind === 'retour' ? 1 : 0; x.days[di].steps = S.map((s, i) => [s, i]).sort((a, b) => r(a[0]) - r(b[0]) || at.get(a[0].id) - at.get(b[0].id) || a[1] - b[1]).map(a => a[0]); }
export async function findPlace(q, near) { await Promise.all([D.ready('food'), D.ready('shop')]); const l = D.search(q, { limit: 1, near }); if (l[0] && (l[0].key || norm(l[0].n)).includes(words(q)[0] || norm(q))) return l[0]; try { return (await N.geocode(q)).find(x => !x.out) || null; } catch { return l[0] || null; } }
/* Remplaçants proches, ouverts à l'heure voulue. */
export function alternatives(s, at, iso, steps, prof, n = 4) {
  const cats = s.cat === 'resto' ? ['resto'] : s.cat === 'cafe' ? ['cafe'] : s.cat === 'parking' ? ['parking'] : [...new Set([s.cat, 'culture', 'balade', 'jeu'])].filter(c => CATS[c] && !['lieu', 'event', 'parking'].includes(c)), used = new Set(steps.map(x => x.pid)), wet = N.rainy(iso || today(), at, at + 90), out = [];
  if (cats[0] === 'parking') return rankParkings(s.ll, 240, prof).filter(x => x.p.id !== s.pid).slice(0, n).map(x => x.p);
  const ctx = { iso: iso || today(), used, halal: prof.halal, strictHalal: prof.halal, indoor: !!wet, dark: at > 1080, center: s.ll || D.ZONES[0].ll, radius: 1100, shows: false };
  for (let k = 0; out.length < n && k < n * 2; k++) { const p = pick(cats[k % cats.length], at, ctx.center, ctx); if (p) { used.add(p.id); out.push(p); } else if (cats[0] === 'resto' && !ctx.fast) ctx.fast = true; } return out;
}
export const helpText = 'Dis-moi une envie : « samedi après-midi au Marais, musée et café », « ce soir à deux, dîner halal près de Bastille », « dimanche s\'il pleut ».';
