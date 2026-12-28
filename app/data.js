/* Base de lieux embarquée (OpenStreetMap, Wikidata, Ville de Paris). core au démarrage, le reste à la demande. */
import { norm, hav, isLL, arrName } from './util.js';
import { S } from './store.js';
import { CATS, SUB, INDOOR } from './plan.js';
import { openAt } from './hours.js';

const sets = { core: null, food: null, shop: null }, busy = {}; export const byId = new Map();
export let Q = {}, CREDITS = {}, PARKINGS = [], PMAJ = '', DATE = '';
let ping = () => {}; export const onData = f => { ping = f; };
const KIND = { restaurant: 1 };
const CUIS = { french: 'française', italian: 'italienne', japanese: 'japonaise', chinese: 'chinoise', burger: 'burgers', pizza: 'pizza', sushi: 'sushi', kebab: 'kebab', indian: 'indienne', thai: 'thaï', vietnamese: 'vietnamienne', lebanese: 'libanaise', korean: 'coréenne', coffee_shop: 'coffee shop', sandwich: 'sandwichs', regional: 'régionale', asian: 'asiatique', mexican: 'mexicaine', moroccan: 'marocaine', turkish: 'turque', greek: 'grecque', chicken: 'poulet', seafood: 'poisson et fruits de mer', crepe: 'crêpes', steak_house: 'grillades', american: 'américaine', african: 'africaine', spanish: 'espagnole', ramen: 'ramen', ice_cream: 'glaces', vegetarian: 'végétarienne', tea: 'thé', noodle: 'nouilles', barbecue: 'barbecue', peruvian: 'péruvienne', tapas: 'tapas', brunch: 'brunch', dessert: 'desserts', bubble_tea: 'bubble tea', cake: 'gâteaux', donut: 'donuts', middle_eastern: 'orientale', ethiopian: 'éthiopienne', portuguese: 'portugaise', couscous: 'couscous', bistro: 'bistrot', fish: 'poisson', tunisian: 'tunisienne', algerian: 'algérienne', syrian: 'syrienne', pasta: 'pâtes', salad: 'salades', poke: 'poke', international: 'internationale', breakfast: 'petit-déjeuner', bagel: 'bagels', pakistani: 'pakistanaise', persian: 'persane', bubble: 'bubble tea', tacos: 'tacos', fried_chicken: 'poulet frit' };
export const cuisine = k => k ? k.split(';').map(x => CUIS[x.trim()]).filter(Boolean).slice(0, 2).join(', ') : '';
/* Une ligne de description factuelle, jamais inventée. */
export const describe = p => {
  if (p.sub) return p.sub; if (p.d) return (p.d[0].toUpperCase() + p.d.slice(1)).replace(/,?\s*(située?s?\s+)?(à|de|dans|en)\s+(l'\S+\s+de\s+)?Paris(,? (en )?France)?$/i, ''); const c = cuisine(p.k);
  if (p.c === 'resto') return c ? (/^(burg|piz|sus|keb|cof|san|pou|poi|crê|gri|ram|gla|thé|nou|bar|tap|bru|des|bub|gât|don|cou|bis|pât|sal|pok|pet|bag|tac)/.test(c) ? c[0].toUpperCase() + c.slice(1) : `Cuisine ${c}`) : SUB[p.s] || 'Restaurant'; return SUB[p.s] || (CATS[p.c] || CATS.lieu).one;
};
export const quartier = p => Q[p.q] || ''; export const where = p => p.ar ? `${quartier(p) ? quartier(p) + ', ' : ''}${arrName(p.ar)}` : '';
function unpack(d) {
  const F = d.fields; DATE = d.date;
  return d.rows.map(r => { const o = {}; for (let i = 0; i < r.length; i++) if (r[i] !== 0) o[F[i]] = r[i]; if (r[F.indexOf('f')] === 0) o.free = 1; o.ll = [o.la, o.lo]; o.key = norm(o.n); o.ch = undefined; byId.set(o.id, o); return o; });
}
const file = async n => { const r = await fetch(`data/${n}.json`); if (!r.ok) throw new Error(n); return r.json(); };
export async function loadCore() {
  const [c, q, p] = await Promise.all([file('core'), file('quartiers'), file('parkings')]);
  sets.core = unpack(c); Q = q.q; CREDITS = q.credits; PMAJ = p.maj;
  PARKINGS = p.rows.map(x => ({ ...x, c: 'parking', sub: x.op })); PARKINGS.forEach(x => { x.key = norm(x.n); byId.set(x.id, x); });
}
export function need(n) { if (sets[n]) return true; if (!busy[n]) busy[n] = file(n).then(d => { sets[n] = unpack(d); }).catch(() => { busy[n] = null; }).finally(() => ping()); return false; }
export const ready = async n => { need(n); await busy[n]; return !!sets[n]; };
const SETOF = { resto: 'food', cafe: 'food', shop: 'shop' };
export const setFor = c => SETOF[c] || 'core';
export function all(cat) {
  if (cat === 'parking') return PARKINGS; const n = setFor(cat);
  if (cat && cat !== 'all') return need(n) ? sets[n].filter(p => p.c === cat) : [];
  return [...(sets.core || []), ...(sets.food || []), ...(sets.shop || [])];
}
export const isLoading = cat => cat && cat !== 'all' && cat !== 'parking' && !sets[setFor(cat)];
export const place = id => byId.get(id) || S.places[id] || S.favs[id]?.p || S.log[id]?.p || null;

/* ---------- Recherche locale : nom, puis catégorie, cuisine, quartier ---------- */
export function search(q, { limit = 30, near = null, zone = 0 } = {}) {
  const w = norm(q).split(/\s+/).filter(Boolean); if (!w.length) return []; need('food'); need('shop');
  const full = w.join(' '), res = [];
  const score = p => {
    const k = p.key || norm(p.n); let s = 0;
    if (k === full) s = 100; else if (k.startsWith(full)) s = 70; else if (k.includes(full)) s = 48; else { let n = 0; for (const x of w) if (k.includes(x)) n++; if (n === w.length) s = 36; else { const h = p._h ||= norm([SUB[p.s], (CATS[p.c] || {}).one, cuisine(p.k), quartier(p), p.ar ? arrName(p.ar) : '', p.h ? 'halal' : '', p.a].join(' ')); let m = 0; for (const x of w) if (k.includes(x) || (x.length > 2 && h.includes(x))) m++; if (m === w.length) s = 14 + n * 6; } }
    if (!s) return 0; s += Math.min(18, (p.sl || 0) / 4) + (p.o ? 1.5 : 0); if (near) s -= Math.min(14, hav(near, p.ll) / 500); return s;
  };
  for (const p of [...Object.values(S.places), ...PARKINGS, ...all()]) { if (!isLL(p.ll)) continue; const s = score(p); if (s > 0) res.push([s, p]); }
  /* « sushi opéra » : le quartier connu devient une zone, le reste une recherche. */
  if (!res.length && !zone) for (const z of ZONES) { const k = z.k.find(k => new RegExp(`(^|\\s)${k}(\\s|$)`).test(full)); if (k) { const rest = full.replace(new RegExp(`(^|\\s)${k}(?=\\s|$)`), ' ').replace(/\b(a|au|aux|pres|de|du|vers|le|la|les)\b/g, ' ').trim(); return rest ? search(rest, { limit: 400, near: z.ll, zone: 1 }).filter(p => hav(p.ll, z.ll) < z.r * 1.3).slice(0, limit) : byDist(all().filter(p => p.im), z.ll).slice(0, limit); } }
  return res.sort((a, b) => b[0] - a[0]).slice(0, limit).map(x => x[1]);
}
/* ---------- Filtres d'Explorer et de la carte ---------- */
export function filter(list, f, now) {
  return list.filter(p => (!f.ar || p.ar === f.ar) && (!f.halal || p.h) && (!f.free || p.free || (p.c === 'balade' && p.s !== 'viewpoint' && !p.f)) && (!f.terrace || p.t) && (!f.indoor || INDOOR.has(p.s)) && (!f.veg || p.v) &&
    (!f.near || !f.max || hav(f.near, p.ll) <= f.max) && (!f.open || openAt(p.o, now.date, now.min)?.open) && (!f.sub || p.s === f.sub));
}
export const byDist = (list, ll) => list.map(p => [hav(ll, p.ll), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
export const nearby = (ll, cats, max = 700, n = 12) => byDist(cats.flatMap(c => all(c)).filter(p => Math.abs(p.ll[0] - ll[0]) < .012 && hav(p.ll, ll) < max), ll).slice(0, n);
export const isIndoor = p => INDOOR.has(p.s);

/* ---------- Photos : copie locale si elle existe, sinon Wikimedia Commons ---------- */
let LOCAL = new Set(); export const setLocal = a => { LOCAL = new Set(a); };
export const photo = (p, w = 960) => !p ? null : p.img ? p.img : LOCAL.has(p.id) ? `img/lieux/${p.id}.webp` : p.im ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(p.im)}?width=${w}` : null;
export const credit = p => { const c = p?.im && CREDITS[p.im]; return p?.credit || (c ? `${c[0] || 'Wikimedia Commons'}${c[1] ? ', ' + c[1] : ''}` : p?.im ? 'Wikimedia Commons' : ''); };
export const creditUrl = p => p?.im ? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(p.im)}` : '';

/* Quartiers usuels : centre et rayon, pour l'assistant et les filtres. */
export const ZONES = [
  ['Le Marais', ['marais', 'saint-paul', 'vosges'], 48.8583, 2.3594, 750], ['Montmartre', ['montmartre', 'sacre-coeur', 'abbesses'], 48.8855, 2.3395, 750], ['Saint-Germain-des-Prés', ['saint-germain', 'st germain', 'saint germain'], 48.8534, 2.3340, 700],
  ['Quartier latin', ['quartier latin', 'pantheon', 'latin', 'saint-michel'], 48.8485, 2.3465, 750], ['Bastille', ['bastille'], 48.8532, 2.3695, 750], ['Canal Saint-Martin', ['canal', 'saint-martin', 'republique'], 48.8710, 2.3650, 750],
  ['Champs-Élysées', ['champs', 'elysees', 'arc de triomphe', 'grand palais'], 48.8690, 2.3080, 900], ['Opéra', ['opera', 'grands boulevards', 'haussmann', 'galeries lafayette'], 48.8720, 2.3340, 800], ['Louvre et Tuileries', ['louvre', 'tuileries', 'palais royal', 'rivoli'], 48.8635, 2.3350, 700],
  ['Les Halles', ['halles', 'chatelet', 'beaubourg', 'montorgueil'], 48.8620, 2.3470, 650], ['Tour Eiffel et Trocadéro', ['eiffel', 'trocadero', 'champ-de-mars', 'champ de mars'], 48.8600, 2.2920, 900], ['Île de la Cité et Saint-Louis', ['ile saint-louis', 'cite', 'notre-dame', 'notre dame', 'ile'], 48.8530, 2.3510, 600],
  ['Belleville et Ménilmontant', ['belleville', 'menilmontant'], 48.8705, 2.3830, 850], ['Pigalle et South Pigalle', ['pigalle', 'sopi', 'martyrs'], 48.8800, 2.3370, 600], ['Bercy', ['bercy', 'cour saint-emilion'], 48.8355, 2.3835, 850], ['La Villette', ['villette'], 48.8915, 2.3880, 900],
  ['Butte-aux-Cailles', ['butte-aux-cailles', 'butte aux cailles'], 48.8275, 2.3510, 600], ['Batignolles', ['batignolles'], 48.8860, 2.3190, 700], ['Passy', ['passy', '16e'], 48.8580, 2.2790, 850], ['Montparnasse', ['montparnasse'], 48.8425, 2.3240, 750],
  ['Père-Lachaise', ['pere-lachaise', 'pere lachaise', 'oberkampf'], 48.8640, 2.3870, 850], ['Invalides et Orsay', ['invalides', 'orsay'], 48.8585, 2.3180, 750], ['Nation', ['nation'], 48.8483, 2.3960, 750], ['Parc Monceau et Ternes', ['monceau', 'ternes'], 48.8795, 2.3050, 750]
].map(([n, k, a, o, r]) => ({ n, k, ll: [a, o], r }));
