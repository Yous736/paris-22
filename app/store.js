/* État de l'appli : un seul document, gardé en localStorage (immédiat) et doublé dans IndexedDB (secours).
   Les anciennes données (paris28*, paris22*) sont reprises une fois et jamais effacées. */
import { clone, uid, isLL, parseT, today } from './util.js';
import { newOuting } from './plan.js';
import { SEED28, SEED28B, SEED22 } from './seed.js';

const KEY = 'paris.v2', SAFE = 'paris.v2.prev';
export const HOME0 = { name: "Val d'Europe", ll: [48.8530, 2.7826] };
const base = () => ({
  v: 2, profile: { name: '', home: HOME0, people: 2, maxWalk: 18, margin: 50, halal: true, budgetMeal: 35, carHeight: null, ticket: null, theme: 'auto', mapStyle: 'plan', nav: 'google', welcomed: false },
  outings: [], favs: {}, cols: [{ id: 'envies', name: 'À tester' }], log: {}, places: {}, chat: [], recent: []
});
export const kv = (() => {
  let db; const open = () => db ||= new Promise((ok, ko) => { const r = indexedDB.open('paris', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  const tx = async (m, f) => { const d = await open(); return new Promise((ok, ko) => { const r = f(d.transaction('kv', m).objectStore('kv')); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); }); };
  return { get: k => tx('readonly', s => s.get(k)).catch(() => undefined), set: (k, v) => tx('readwrite', s => s.put(v, k)).catch(() => {}), del: k => tx('readwrite', s => s.delete(k)).catch(() => {}),
    prune: async (pre, max) => { try { const ks = (await tx('readonly', s => s.getAllKeys())).filter(k => String(k).startsWith(pre)); for (const k of ks.slice(0, Math.max(0, ks.length - max))) await tx('readwrite', s => s.delete(k)); } catch {} } };
})();

export let S = base();
const subs = new Set(); export const onChange = f => subs.add(f);
let failed = false; export const storageFailed = () => failed;
let t = 0;
export function save(silent) {
  try { localStorage.setItem(KEY, JSON.stringify(S)); failed = false; } catch { failed = true; }
  clearTimeout(t); t = setTimeout(() => kv.set('state', clone(S)), 600);
  if (!silent) subs.forEach(f => f());
}
const readLS = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const valid = s => s && typeof s === 'object' && s.v === 2 && Array.isArray(s.outings) && s.profile;
const merge = s => { const b = base(); return { ...b, ...s, profile: { ...b.profile, ...s.profile } }; };

export async function load() {
  let s = readLS(KEY); if (!valid(s)) s = await kv.get('state');
  if (valid(s)) { S = merge(s); if (soir28()) save(true); return; }
  S = base(); migrate(); soir28(); save(true);
  try { navigator.storage?.persist?.(); } catch {}
}
/* Reprise du parcours de l'ancienne appli, avec ses modifications, ses étapes cochées et sa liste. */
export function legacyOuting(seed, plan, st, meta) {
  let steps = clone(seed);
  if (Array.isArray(plan) && plan.length) steps = plan.map((p, i) => {
    const o = seed.find(x => x.id === p.id), same = o && o.name === p.name, id = String(p.id || 'l' + i);
    const s = same ? clone(o) : { id, kind: ['depart', 'parking', 'retour'].includes(p.id) ? p.id : 'place', cat: { fork: 'resto', bag: 'shop', star: 'jeu', umb: 'culture' }[p.ico] || 'lieu', dur: o ? o.dur : 45, name: String(p.name || 'Étape'), facts: p.facts || [], links: p.links || undefined };
    s.t = parseT(p.t) ?? s.t ?? null; s.sub = p.sub || ''; if (isLL(p.ll)) s.ll = p.ll; else if (p.id !== 'depart') delete s.ll; if (p.alt && !s.alt) s.alt = p.alt;
    return s;
  });
  steps.forEach(s => { if (s.t != null && s.t < 300) s.t += 1440; if (st?.done?.[s.id]) s.done = true; if (st?.skip?.[s.id]) s.skip = true; });
  return newOuting({ ...meta, home: HOME0.ll, draft: false, days: [{ date: meta.date, start: steps[0]?.t ?? 1020, steps }], todo: (meta.todo || []).map(([id, l]) => ({ id, l, d: !!st?.todo?.[id] })) });
}
function migrate() {
  S.outings.push(legacyOuting(SEED28, readLS('paris28plan'), readLS('paris28v1'), { id: 's28dec26', seed: 28, date: '2026-12-28', title: 'Soirée au Grand Palais', photo: 'https://etc8auxhgaiydu6q.public.blob.vercel-storage.com/events/grand-palais-des-glaces-2026-patinoire/detail.jpg', credit: 'Photo Fugace', people: 2,
    todo: [['t1', 'Appeler le Beef Club : certificat halal'], ['t2', 'Réserver la table pour 19h45'], ['t3', 'Acheter les billets de patinoire'], ['t4', 'Prendre des gants'], ['t5', 'Tickets de métro sur Île-de-France Mobilités']] }));
  S.outings.push(legacyOuting(SEED22, readLS('paris22plan'), readLS('paris22v2'), { id: 's22dec26', seed: 22, date: '2026-12-22', title: 'Illuminations des Champs', photo: 'img/champs.jpg', credit: 'Wikimedia Commons', people: 2 }));
}

/* Nouveau programme du 28, ajouté une seule fois. L'ancien reste dans les sorties, sans date. */
function soir28() {
  if (S.profile.soir28 || today() > '2026-12-28') return false; S.profile.soir28 = true;
  const old = S.outings.find(o => o.id === 's28dec26'); if (old) { old.days.forEach(d => d.date = null); old.draft = true; old.title = 'Ancienne soirée (patinoire)'; }
  S.outings.push(legacyOuting(SEED28B, null, null, { id: 's28soir', date: '2026-12-28', title: 'Fioko, Galeries et Beef Club', photo: 'img/hero.jpg', people: 2,
    todo: [['t1', 'Appeler le Beef Club : table à 21h et certificat halal'], ['t2', 'Payer le stationnement jusqu\'à 20h (EasyPark)']] }));
  return true;
}

/* ---------- Sorties : toute modification passe par ici et peut s'annuler ---------- */
const undo = [];
export const outing = id => S.outings.find(o => o.id === id);
export function edit(id, fn) {
  const o = outing(id); if (!o) return null; const before = clone(o); fn(o); o.updated = Date.now(); undo.push({ id, before }); if (undo.length > 40) undo.shift(); save(); return o;
}
export function addOuting(o) { S.outings.push(o); undo.push({ id: o.id, before: null }); save(); return o; }
export function removeOuting(id) { const o = outing(id); if (!o) return; undo.push({ id, before: clone(o) }); S.outings = S.outings.filter(x => x.id !== id); save(); }
export const canUndo = id => undo.some(u => !id || u.id === id);
export function undoLast(id) {
  let i = undo.length - 1; if (id) while (i >= 0 && undo[i].id !== id) i--; if (i < 0) return false;
  const [u] = undo.splice(i, 1), k = S.outings.findIndex(o => o.id === u.id);
  if (!u.before) S.outings.splice(k, 1); else if (k >= 0) S.outings[k] = u.before; else S.outings.push(u.before);
  save(); return true;
}

/* ---------- Favoris, collections, notes personnelles ---------- */
const slim = p => ({ id: p.id, n: p.n, c: p.c, s: p.s, ll: p.ll, ar: p.ar, a: p.a, o: p.o, h: p.h, w: p.w, p: p.p, im: p.im, d: p.d, k: p.k, sub: p.sub, img: p.img, url: p.url });
export const isFav = id => !!S.favs[id];
export function toggleFav(p, col) { if (S.favs[p.id] && !col) delete S.favs[p.id]; else S.favs[p.id] = { p: slim(p), at: Date.now(), cols: S.favs[p.id]?.cols || (col ? [col] : []) }; save(); return isFav(p.id); }
export function toggleCol(p, col) { if (!S.favs[p.id]) S.favs[p.id] = { p: slim(p), at: Date.now(), cols: [] }; const c = S.favs[p.id].cols; c.includes(col) ? c.splice(c.indexOf(col), 1) : c.push(col); save(); }
export const addCol = name => { const c = { id: uid('c'), name: name.slice(0, 40) }; S.cols.push(c); save(); return c; };
export const removeCol = id => { S.cols = S.cols.filter(c => c.id !== id); Object.values(S.favs).forEach(f => f.cols = f.cols.filter(c => c !== id)); save(); };
export const logOf = id => S.log[id] || { visits: [], rate: 0, note: '' };
export function setLog(p, patch) { S.log[p.id] = { ...logOf(p.id), p: slim(p), ...patch }; save(); }
export function visit(p, date = today(), on = true) { const l = logOf(p.id), v = new Set(l.visits); on ? v.add(date) : v.delete(date); setLog(p, { visits: [...v].sort().reverse() }); }
export function addPlace(p) { S.places[p.id] = p; save(); return p; }

/* ---------- Sauvegarde externe (la clé API n'en fait jamais partie : elle vit dans une autre entrée) ---------- */
export const exportData = () => JSON.stringify({ app: 'paris', exported: new Date().toISOString(), state: S }, null, 1);
export function importData(txt) {
  const d = JSON.parse(txt); if (d?.app !== 'paris' || !valid(d.state)) throw new Error("Ce fichier n'est pas une sauvegarde de l'appli Paris.");
  try { localStorage.setItem(SAFE, JSON.stringify(S)); } catch {} S = merge(d.state); save();
}
export const secret = { get: k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} } };
