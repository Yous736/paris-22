/* Outils communs : texte, HTML sûr, temps, distances. Aucun accès au DOM ici : tout est testable sous Node. */

/* ---------- HTML : tout ce qui est interpolé est échappé, sauf ce qui sort déjà de html`` ---------- */
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const out = v => v === null || v === undefined || v === false || v === true ? '' : Array.isArray(v) ? v.map(out).join('') : v instanceof Safe ? v.s : esc(v);
export const html = (st, ...v) => new Safe(st.reduce((a, s, i) => a + s + (i < v.length ? typeof v[i] === 'boolean' && s.endsWith('="') ? v[i] : out(v[i]) : ''), ''));
export const raw = s => new Safe(String(s));
/* Seuls http(s), tel et mailto sont acceptés dans un lien venu de données externes. */
export const safeUrl = u => /^(https?:|tel:|mailto:)/i.test(String(u || '')) ? String(u) : '';

export const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").replace(/œ/g, 'oe').trim();
export const clone = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
export const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const plural = (n, s, p) => `${n} ${Math.abs(n) < 2 ? s : p || s + 's'}`;
export const stripHtml = s => String(s ?? '').replace(/<(br|\/p|\/li|\/h\d)[^>]*>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;|\u00a0/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\n{3,}/g, '\n\n').trim();

/* ---------- Temps : minutes depuis minuit (peut dépasser 1440 après minuit), dates AAAA-MM-JJ ---------- */
export const TZ = 'Europe/Paris';
const partsFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export function parisNow(d = new Date()) {
  const p = Object.fromEntries(partsFmt.formatToParts(d).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
}
export const today = () => parisNow().date;
export const nowMin = () => parisNow().min;
export const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const dayDiff = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
export const weekday = iso => (new Date(iso + 'T12:00:00Z').getUTCDay() + 6) % 7; // 0 = lundi
export const fmtT = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`; };
export const inputT = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const parseT = s => { const m = /^\s*(\d{1,2})\s*(?:h|:)\s*(\d{2})?\s*$/i.exec(String(s ?? '')); return m && +m[1] < 24 && +(m[2] || 0) < 60 ? +m[1] * 60 + +(m[2] || 0) : null; };
export const fmtDur = m => { m = Math.max(0, Math.round(m)); const h = Math.floor(m / 60), r = m % 60; return h ? `${h} h${r ? ' ' + String(r).padStart(2, '0') : ''}` : `${r} min`; };
const dfmt = o => { const f = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...o }); return iso => f.format(new Date(iso + 'T12:00:00Z')); };
export const fmtDate = dfmt({ weekday: 'long', day: 'numeric', month: 'long' });
export const fmtDateShort = dfmt({ weekday: 'short', day: 'numeric', month: 'short' });
export const fmtDay = dfmt({ weekday: 'long' });
export const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
export function relDate(iso, ref = today()) {
  const d = dayDiff(ref, iso);
  return d === 0 ? "Aujourd'hui" : d === 1 ? 'Demain' : d === -1 ? 'Hier' : d > 1 && d < 7 ? cap(fmtDay(iso)) : cap(fmtDateShort(iso));
}
/* Instant UTC d'une heure de Paris : sert aux horaires de transport et au calendrier. */
export function parisToDate(iso, min) {
  const day = addDays(iso, Math.floor(min / 1440)), m = ((min % 1440) + 1440) % 1440;
  const guess = new Date(`${day}T${inputT(m)}:00Z`), p = parisNow(guess);
  const off = dayDiff(day, p.date) * 1440 + p.min - m;
  return new Date(guess.getTime() - off * 60000);
}

/* ---------- Géographie : [lat, lon] partout ---------- */
export function hav(a, b) {
  const R = 6371000, d = Math.PI / 180, x = (b[0] - a[0]) * d, y = (b[1] - a[1]) * d;
  const h = Math.sin(x / 2) ** 2 + Math.cos(a[0] * d) * Math.cos(b[0] * d) * Math.sin(y / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const isLL = a => Array.isArray(a) && a.length === 2 && a.every(Number.isFinite) && Math.abs(a[0]) <= 90 && Math.abs(a[1]) <= 180;
export const inParis = ll => isLL(ll) && ll[0] > 48.80 && ll[0] < 48.92 && ll[1] > 2.22 && ll[1] < 2.47;
export const fmtDist = m => m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.', ',')} km`;
export const euro = n => n === null || n === undefined || !Number.isFinite(n) ? '' : (Math.abs(n - Math.round(n)) < 0.005 ? String(Math.round(n)) : n.toFixed(2).replace('.', ',')) + ' €';
export const arrName = n => n === 1 ? '1er' : `${n}e`;
export const centroid = pts => pts.length ? [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length] : null;

/* Polyligne encodée (OSRM précision 5, MOTIS précision 6 ou 7) -> [[lat, lon]] */
export function decodePoly(str, prec = 5) {
  const f = 10 ** prec, o = []; let i = 0, la = 0, lo = 0;
  const next = () => { let r = 0, s = 0, b; do { b = str.charCodeAt(i++) - 63; r += (b & 31) * 2 ** s; s += 5; } while (b >= 32 && i < str.length); return r % 2 ? -(r + 1) / 2 : r / 2; };
  while (i < str.length) { la += next(); lo += next(); o.push([la / f, lo / f]); }
  return o;
}

/* ---------- Liens vers les applis de navigation ---------- */
export const nav = {
  google: (to, from, mode = 'walking') => `https://www.google.com/maps/dir/?api=1${from ? `&origin=${from[0]},${from[1]}` : ''}&destination=${to[0]},${to[1]}&travelmode=${mode}`,
  plans: (to, from, mode = 'walking') => `https://maps.apple.com/?${from ? `saddr=${from[0]},${from[1]}&` : ''}daddr=${to[0]},${to[1]}&dirflg=${{ walking: 'w', transit: 'r', driving: 'd', bicycling: 'b' }[mode] || 'w'}`,
  waze: to => `https://waze.com/ul?ll=${to[0]}%2C${to[1]}&navigate=yes`,
  citymapper: (to, name) => `https://citymapper.com/directions?endcoord=${to[0]}%2C${to[1]}&endname=${encodeURIComponent(name || '')}`,
  search: (name, ll) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name + (ll ? ` ${ll[0]},${ll[1]}` : ' Paris'))}`
};
