/* Services en ligne, tous sans clé par défaut. Chaque ressource : { data, loading, error, at }, gardée hors connexion dans IndexedDB.
   Itinéraires : OSRM (FOSSGIS). Transports : Transitous (horaires IDFM). Météo : Open-Meteo. Événements, Vélib' : Ville de Paris. */
import { hav, decodePoly, parisToDate, stripHtml, isLL, inParis, today, addDays, norm } from './util.js';
import { kv, secret } from './store.js';

let ping = () => {}; export const onNet = f => { ping = f; };
const mem = new Map();
class NetError extends Error {}
export async function getJSON(url, { timeout = 15000, ...o } = {}) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), timeout);
  try { const r = await fetch(url, { signal: c.signal, ...o }); if (!r.ok) throw new NetError(r.status === 429 ? 'Service saturé, réessaie dans une minute.' : `Service indisponible (${r.status}).`); return await r.json(); }
  catch (e) { throw e instanceof NetError ? e : new NetError(navigator.onLine === false ? 'Hors connexion.' : 'Service injoignable.'); } finally { clearTimeout(t); }
}
/* Rend ce qu'on a tout de suite, puis rafraîchit. ttl en minutes. */
export function resource(key, ttl, fetcher) {
  let e = mem.get(key);
  if (!e) { e = { data: null, loading: true, error: null, at: 0 }; mem.set(key, e); kv.get('r:' + key).then(c => { if (c && !e.at) { e.data = c.data; e.at = c.at; ping(); } go(); }); }
  else if (!e.loading && Date.now() - e.at > ttl * 6e4 && Date.now() - (e.tried || 0) > 3e4) go();
  function go() {
    if (e.at && Date.now() - e.at < ttl * 6e4) { e.loading = false; ping(); return; }
    e.loading = true; e.tried = Date.now();
    fetcher().then(d => { e.data = d; e.at = Date.now(); e.error = null; kv.set('r:' + key, { data: d, at: e.at }); }).catch(x => { e.error = x.message; }).finally(() => { e.loading = false; ping(); });
  }
  return e;
}
export const retry = () => { mem.forEach(e => { if (e.error) { e.tried = 0; e.at = 0; } }); fails.clear(); ping(); };

/* ---------- Météo ---------- */
export const weather = () => resource('meteo', 45, async () => {
  const d = await getJSON('https://api.open-meteo.com/v1/forecast?latitude=48.857&longitude=2.352&current=temperature_2m,apparent_temperature,weather_code,precipitation,is_day,wind_speed_10m&hourly=temperature_2m,precipitation_probability,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&timezone=Europe%2FParis&forecast_days=14');
  const days = {}; d.daily.time.forEach((t, i) => days[t] = { c: d.daily.weather_code[i], hi: Math.round(d.daily.temperature_2m_max[i]), lo: Math.round(d.daily.temperature_2m_min[i]), p: d.daily.precipitation_probability_max[i] ?? 0, rise: d.daily.sunrise[i].slice(11), set: d.daily.sunset[i].slice(11), h: [] });
  d.hourly.time.forEach((t, i) => days[t.slice(0, 10)]?.h.push([Math.round(d.hourly.temperature_2m[i]), d.hourly.precipitation_probability[i] ?? 0, d.hourly.weather_code[i]]));
  return { now: { t: Math.round(d.current.temperature_2m), f: Math.round(d.current.apparent_temperature), c: d.current.weather_code, day: d.current.is_day, w: Math.round(d.current.wind_speed_10m) }, days };
});
const WX = [[0, 'Ciel dégagé', 'sun'], [1, 'Peu nuageux', 'partly'], [2, 'Éclaircies', 'partly'], [3, 'Couvert', 'cloud'], [48, 'Brouillard', 'fog'], [57, 'Bruine', 'rain'], [67, 'Pluie', 'rain'], [77, 'Neige', 'snow'], [82, 'Averses', 'rain'], [86, 'Averses de neige', 'snow'], [99, 'Orage', 'storm']];
export const wx = (c, day = 1) => { const x = WX.find(w => c <= w[0]) || WX[3]; return { l: x[1], i: x[2] === 'sun' && !day ? 'moon' : x[2] }; };
export const rainy = (iso, from = 600, to = 1320) => { const d = weather().data?.days[iso]; if (!d) return null; const h = d.h.slice(Math.floor(from / 60), Math.min(24, Math.ceil(to / 60))); return h.length ? Math.max(...h.map(x => x[1])) >= 50 : null; };
export const wxAt = (iso, min) => { const d = weather().data?.days[min >= 1440 ? addDays(iso, 1) : iso]; const h = d?.h[Math.floor((min % 1440) / 60)]; return h ? { t: h[0], p: h[1], ...wx(h[2], (min % 1440) > 480 && (min % 1440) < 1080) } : null; };

/* ---------- Trajets ---------- */
const legs = new Map(), fails = new Map(), queue = []; let running = false;
const k5 = p => p[0].toFixed(5) + ',' + p[1].toFixed(5);
const PROF = { walk: ['foot', 'foot'], bike: ['bike', 'bike'], car: ['car', 'driving'] };
export const trafficKey = () => secret.get('tomtomKey');
const slot = (iso, min) => iso && min != null ? `${iso}T${Math.floor(((min % 1440) + 1440) % 1440 / 20)}` : '';
const legKey = (a, b, mode, iso, min) => `${mode}|${k5(a)}|${k5(b)}` + (mode === 'transit' ? '|' + slot(iso, min) : mode === 'car' && trafficKey() ? '|tt' + slot(iso, min) : '');
/* Durée réelle si connue, sinon null (le moteur affiche alors une estimation) et mise en file. */
export function legOf(a, b, mode, iso, min) {
  const key = legKey(a, b, mode, iso, min), v = legs.get(key); if (v) return v;
  if (v === undefined) { legs.set(key, null); kv.get('l:' + key).then(c => { if (c) { legs.set(key, c); ping(); } else push({ key, a, b, mode, iso, min }); }); }
  else if (fails.has(key) && Date.now() - fails.get(key) > 6e4) { fails.delete(key); push({ key, a, b, mode, iso, min }); }
  return null;
}
export const routeError = () => fails.size > 0;
function push(j) { queue.push(j); if (!running) { running = true; run(); } }
async function run() {
  while (queue.length) {
    const j = queue.shift();
    try { const r = j.mode === 'transit' ? await transit(j) : j.mode === 'car' && trafficKey() ? await tomtom(j).catch(() => osrm(j)) : await osrm(j); legs.set(j.key, r); kv.set('l:' + j.key, r); } catch { fails.set(j.key, Date.now()); }
    ping(); await new Promise(r => setTimeout(r, j.mode === 'transit' ? 250 : 350));
  }
  running = false; kv.prune('l:', 500);
}
async function osrm({ a, b, mode }) {
  const [srv, p] = PROF[mode], d = await getJSON(`https://routing.openstreetmap.de/routed-${srv}/route/v1/${p}/${a[1]},${a[0]};${b[1]},${b[0]}?overview=full&geometries=polyline&steps=true`), r = d.routes?.[0]; if (!r) throw 0;
  const park = mode === 'car' ? 4 : 0;
  return { mode, min: Math.max(1, Math.round(r.duration / 60) + park), dist: Math.round(r.distance), geo: decodePoly(r.geometry), src: 'osrm', steps: r.legs[0].steps.map(s => ({ t: s.maneuver.type, m: s.maneuver.modifier, n: s.name || '', r: s.ref || '', d: Math.round(s.distance), e: s.maneuver.exit, ll: [s.maneuver.location[1], s.maneuver.location[0]] })) };
}
async function transit({ a, b, iso, min }) {
  const at = parisToDate(iso || today(), min ?? 720).toISOString();
  const d = await getJSON(`https://api.transitous.org/api/v5/plan?fromPlace=${a[0]},${a[1]}&toPlace=${b[0]},${b[1]}&time=${encodeURIComponent(at)}&numItineraries=4&maxPreTransitTime=1500`, { timeout: 25000 });
  const list = (d.itineraries || []).map(i => ({ start: i.startTime, end: i.endTime, min: Math.round((Date.parse(i.endTime) - Date.parse(at)) / 6e4), tr: i.transfers, legs: i.legs.map(l => ({ m: l.mode, l: l.routeShortName || l.displayName || '', c: l.routeColor ? '#' + l.routeColor.replace(/[^0-9a-f]/gi, '') : '', tc: l.routeTextColor ? '#' + l.routeTextColor.replace(/[^0-9a-f]/gi, '') : '', from: l.from.name, to: l.to.name, s: l.startTime, e: l.endTime, h: l.headsign || '', n: (l.intermediateStops || []).length + 1, rt: !!l.realTime, geo: l.legGeometry ? decodePoly(l.legGeometry.points, l.legGeometry.precision || 6) : [] })) }));
  list.sort((x, y) => x.min + x.tr * 3 - y.min - y.tr * 3); const x = list[0]; if (!x) throw 0;
  return { mode: 'transit', min: Math.max(1, x.min), dist: Math.round(hav(a, b)), src: 'gtfs', it: x, alts: list.slice(1, 3), geo: x.legs.flatMap(l => l.geo) };
}
/* Trafic réel : actif seulement si une clé TomTom est saisie dans les réglages. */
async function tomtom({ a, b, iso, min }) {
  const t = parisToDate(iso, min ?? 720), dep = t.getTime() > Date.now() + 12e4 ? `&departAt=${t.toISOString().slice(0, 19)}Z` : '';
  const d = await getJSON(`https://api.tomtom.com/routing/1/calculateRoute/${a[0]},${a[1]}:${b[0]},${b[1]}/json?key=${encodeURIComponent(trafficKey())}&traffic=true&travelMode=car${dep}`), r = d.routes[0];
  return { mode: 'car', min: Math.round(r.summary.travelTimeInSeconds / 60) + 4, delay: Math.round(r.summary.trafficDelayInSeconds / 60), dist: r.summary.lengthInMeters, geo: r.legs[0].points.map(p => [p.latitude, p.longitude]), src: 'live', steps: [] };
}
/* Matrice à pied pour l'optimisation ; null si le service ne répond pas (distances à vol d'oiseau alors). */
export async function walkMatrix(pts) {
  if (pts.length < 2 || pts.length > 25) return null;
  try {
    const d = await getJSON(`https://routing.openstreetmap.de/routed-foot/table/v1/foot/${pts.map(p => p[1] + ',' + p[0]).join(';')}?annotations=duration,distance`, { timeout: 9000 }), ix = new Map(pts.map((p, i) => [k5(p), i]));
    return (a, b) => { const i = ix.get(k5(a)), j = ix.get(k5(b)); return i == null || j == null || d.durations[i][j] == null ? null : { mode: 'walk', min: Math.max(1, Math.round(d.durations[i][j] / 60)), dist: Math.round(d.distances[i][j]), src: 'osrm' }; };
  } catch { return null; }
}
const M = { left: 'à gauche', right: 'à droite', 'slight left': 'légèrement à gauche', 'slight right': 'légèrement à droite', 'sharp left': 'franchement à gauche', 'sharp right': 'franchement à droite', straight: 'tout droit', uturn: 'et fais demi-tour' };
export function instruction(s) {
  const on = s.n || s.r ? ` ${/^(rue|avenue|place|allée|route|voie|promenade|passage|sortie|bretelle|galerie|esplanade|impasse|cour|villa|cité|chaussée|autoroute)/i.test(s.n) ? 'sur' : 'sur'} ${s.n || s.r}` : '', m = M[s.m] || 'tout droit';
  if (s.t === 'depart') return `Pars${on}`; if (s.t === 'arrive') return 'Tu es arrivé'; if (/roundabout|rotary/.test(s.t)) return `Au rond-point, prends la ${s.e ? (s.e === 1 ? '1re' : s.e + 'e') + ' sortie' : 'sortie'}${on}`;
  if (s.t === 'merge' || s.t === 'on ramp') return `Insère-toi${on}`; if (s.t === 'off ramp') return `Prends la sortie ${m}${on}`; if (s.t === 'fork') return `Reste ${m.replace('légèrement ', '')}${on}`;
  if (s.t === 'new name' || s.t === 'continue' && s.m === 'straight') return `Continue${on}`; return s.m === 'straight' ? `Continue tout droit${on}` : `Tourne ${m}${on}`;
}

/* ---------- Recherche d'adresses ---------- */
export async function geocode(q) {
  const box = inParis; const out = [], add = (n, a, ll, ar) => { if (isLL(ll) && !out.some(o => hav(o.ll, ll) < 30 && norm(o.n) === norm(n))) out.push({ id: `g${ll[0].toFixed(5)}_${ll[1].toFixed(5)}`, n, a, ll, ar, c: 'lieu', s: 'adresse', out: !box(ll) }); };
  const [g, o] = await Promise.allSettled([
    getJSON(`https://data.geopf.fr/geocodage/search?q=${encodeURIComponent(q)}&limit=6&lat=48.8566&lon=2.3522`, { timeout: 9000 }),
    getJSON(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=fr&countrycodes=fr&viewbox=2.0,49.05,2.95,48.7&bounded=1&q=${encodeURIComponent(q)}`, { timeout: 9000 })]);
  if (g.status === 'rejected' && o.status === 'rejected') throw g.reason;
  const ar = z => /^750(\d\d)$/.test(z || '') ? +z.slice(3) : /^75116$/.test(z || '') ? 16 : undefined;
  (o.value || []).forEach(x => { const p = x.display_name.split(', '); add(x.name || p.slice(0, 2).join(' '), p.slice(x.name ? 1 : 2, 4).join(', '), [+x.lat, +x.lon], ar((/\b75\d{3}\b/.exec(x.display_name) || [])[0])); });
  (g.value?.features || []).filter(f => f.properties.score > .55).forEach(f => add(f.properties.name, `${f.properties.postcode} ${f.properties.city}`, [f.geometry.coordinates[1], f.geometry.coordinates[0]], ar(f.properties.postcode)));
  return out.slice(0, 9);
}

/* ---------- Ville de Paris : événements et Vélib' ---------- */
const ODP = 'https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/';
const evFields = 'id,event_id,url,title,lead_text,description,date_start,date_end,occurrences,date_description,cover_url,cover_credit,address_name,address_street,address_zipcode,address_city,lat_lon,price_type,price_detail,access_type,access_link,qfap_tags,event_indoor,audience,transport';
const toEvent = e => { const l = e.lat_lon, ll = l ? [l.lat, l.lon] : null, z = /^750(\d\d)$/.exec(e.address_zipcode || ''); return { id: 'ev' + e.id, n: stripHtml(e.title), c: 'event', s: 'event', ll: inParis(ll) ? ll : null, ar: z ? +z[1] : undefined, a: [e.address_name, e.address_street].filter(Boolean).join(', '), sub: stripHtml(e.lead_text), txt: stripHtml(e.description).slice(0, 1800), img: /^https:/.test(e.cover_url || '') ? e.cover_url : null, credit: e.cover_credit || 'Ville de Paris', url: e.url, w: e.access_link || e.url, free: e.price_type === 'gratuit' ? 1 : 0, price: stripHtml(e.price_detail), from: (e.date_start || '').slice(0, 10), to: (e.date_end || '').slice(0, 10), when: stripHtml(e.date_description), occ: (e.occurrences || '').split(';').map(x => x.split('_')).filter(x => x.length === 2).slice(0, 80), tags: e.qfap_tags || '', indoor: String(e.event_indoor) === '1', book: e.access_type === 'obligatoire' }; };
export const events = (from, to) => resource(`ev|${from}|${to}`, 240, async () => {
  const w = `date_start<=date'${addDays(to, 1)}' and date_end>=date'${from}' and address_zipcode like '75*'`, get = o => getJSON(`${ODP}que-faire-a-paris-/records?limit=100&offset=${o}&select=${evFields}&where=${encodeURIComponent(w)}&order_by=${encodeURIComponent('rank desc, date_end')}`, { timeout: 20000 });
  const a = await get(0), more = a.total_count > 100 ? await get(100).catch(() => ({ results: [] })) : { results: [] };
  return [...a.results, ...more.results].map(toEvent).filter(e => e.ll && e.n);
});
/* Séances du jour : l'heure de début si la source la donne. */
export const occOn = (e, iso) => e.occ.map(([a, b]) => [parisLocal(a), parisLocal(b)]).filter(([a]) => a && a.d === iso).map(([a, b]) => [a.m, b ? b.m : null]);
const parisLocal = s => { const m = /^(\d{4}-\d\d-\d\d)T(\d\d):(\d\d)/.exec(s || ''); return m ? { d: m[1], m: +m[2] * 60 + +m[3] } : null; };
export const eventOn = (e, iso) => e.occ.length ? e.occ.some(([a, b]) => a.slice(0, 10) <= iso && b.slice(0, 10) >= iso) : e.from <= iso && e.to >= iso;
export const velib = () => resource('velib', 2, async () => (await getJSON(`${ODP}velib-disponibilite-en-temps-reel/exports/json?select=stationcode,name,numbikesavailable,ebike,mechanical,numdocksavailable,coordonnees_geo&where=${encodeURIComponent("is_renting='OUI'")}`, { timeout: 20000 })).filter(v => v.coordonnees_geo).map(v => ({ id: 'v' + v.stationcode, n: v.name, c: 'velib', b: v.numbikesavailable, e: v.ebike, m: v.mechanical, d: v.numdocksavailable, ll: [v.coordonnees_geo.lat, v.coordonnees_geo.lon] })));
export const wiki = t => resource('w|' + t, 60 * 24 * 30, async () => { const d = await getJSON(`https://fr.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(t)}`); return { x: d.extract, u: d.content_urls?.mobile?.page || d.content_urls?.desktop?.page }; });
