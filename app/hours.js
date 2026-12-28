/* Horaires d'ouverture OpenStreetMap (sous-ensemble courant de la syntaxe opening_hours).
   Principe : si une règle n'est pas comprise, on renvoie null et l'appli affiche « à vérifier » plutôt que d'inventer. */
import { weekday, addDays } from './util.js';

const D = { mo: 0, tu: 1, we: 2, th: 3, fr: 4, sa: 5, su: 6 };
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

/* Jours fériés français, Pâques compris (algorithme de Meeus). */
const phCache = {};
export function holidays(y) {
  if (phCache[y]) return phCache[y];
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
    mo = Math.floor((h + l - 7 * m + 114) / 31), da = (h + l - 7 * m + 114) % 31 + 1;
  const p2 = n => String(n).padStart(2, '0'), easter = `${y}-${p2(mo)}-${p2(da)}`;
  return phCache[y] = new Set(['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25'].map(x => `${y}-${x}`).concat([addDays(easter, 1), addDays(easter, 39), addDays(easter, 50)]));
}

const cache = new Map();
/* -> [{ days:Set|null, ph:bool, months:[[deb,fin]]|null, spans:[[a,b]], off:bool }] ou null */
export function parseHours(src) {
  if (!src) return null;
  if (cache.has(src)) return cache.get(src);
  let res; try { res = parse(src); } catch { res = null; }
  cache.set(src, res); return res;
}
function parse(src) {
  let s = src.trim().replace(/[–—]/g, '-').replace(/\s*-\s*/g, '-').replace(/"[^"]*"/g, '').replace(/\s*\|\|.*$/, '');
  if (/^24\/7$/.test(s)) return [{ days: null, ph: true, months: null, spans: [[0, 1440]], off: false }];
  if (/week|easter|sunrise|sunset|dawn|dusk|\[|\d{4}/i.test(s)) return null;
  /* « Mo-Fr 09:00-12:00, Sa 10:00-12:00 » : la virgule suivie d'un jour après une heure sépare deux règles. */
  s = s.replace(/(\d{2}:\d{2}\+?|off|closed)\s*,\s*(?=(Mo|Tu|We|Th|Fr|Sa|Su|PH))/gi, '$1;');
  const rules = [];
  for (let part of s.split(';')) {
    part = part.trim(); if (!part) continue;
    const r = { days: null, ph: false, months: null, spans: [], off: false };
    const mm = /^((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[A-Za-z0-9 ,-]*?)(?::?\s+)(?=(Mo|Tu|We|Th|Fr|Sa|Su|PH|SH|\d{1,2}:\d{2}|off|closed)|$)/i.exec(part + ' ');
    if (mm) {
      r.months = mm[1].split(',').map(x => {
        const m = /^\s*([A-Z][a-z]{2})(?: (\d{1,2}))?(?:-([A-Z][a-z]{2})?(?: ?(\d{1,2}))?)?\s*$/i.exec(x); if (!m) throw 0;
        const a = MON[m[1].toLowerCase()], b = m[3] ? MON[m[3].toLowerCase()] : a; if (!a || !b) throw 0;
        return [a * 100 + +(m[2] || 1), b * 100 + +(m[4] || (m[3] || !m[2] ? 31 : m[2]))];
      });
      part = part.slice(mm[0].trimEnd().length).trim();
    }
    const dm = /^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?\s*,?\s*)+):?/i.exec(part);
    if (dm) {
      r.days = new Set();
      for (const tok of dm[1].split(',').map(x => x.trim()).filter(Boolean).flatMap(x => x.split(/\s+/))) {
        if (/^PH$/i.test(tok)) { r.ph = true; continue; }
        if (/^SH$/i.test(tok)) continue;
        const [a, b] = tok.toLowerCase().split('-'); if (!(a in D) || (b && !(b in D))) throw 0;
        for (let i = D[a]; ; i = (i + 1) % 7) { r.days.add(i); if (!b || i === D[b]) break; }
      }
      part = part.slice(dm[0].length).trim();
    }
    if (/^(off|closed)$/i.test(part)) r.off = true;
    else if (part === '' || /^open$/i.test(part)) r.spans = [[0, 1440]];
    else for (const t of part.split(',')) {
      const m = /^\s*(\d{1,2}):(\d{2})(?:-(\d{1,2}):(\d{2}))?(\+)?\s*(?:open)?\s*$/.exec(t); if (!m || !m[3]) throw 0;
      const a = +m[1] * 60 + +m[2]; let b = +m[3] * 60 + +m[4]; if (b <= a) b += 1440;
      r.spans.push([a, b]);
    }
    rules.push(r);
  }
  return rules.length ? rules : null;
}
const inMonths = (ms, iso) => { const k = +iso.slice(5, 7) * 100 + +iso.slice(8, 10); return ms.some(([a, b]) => a <= b ? k >= a && k <= b : k >= a || k <= b); };

/* Plages d'un jour donné : [[a,b]…], [] si fermé, null si inconnu. La dernière règle qui s'applique gagne. */
export function spansOn(src, iso) {
  const rules = parseHours(src); if (!rules) return null;
  const wd = weekday(iso), ph = holidays(+iso.slice(0, 4)).has(iso); let res = [];
  for (const r of rules) {
    if (r.months && !inMonths(r.months, iso)) continue;
    const onlyPh = r.days && !r.days.size && r.ph;
    if (onlyPh ? !ph : !(r.days === null || r.days.has(wd) || (ph && r.ph))) continue;
    res = r.off ? [] : r.spans;
  }
  return res.slice().sort((x, y) => x[0] - y[0]);
}
/* État à un instant : { open, until, next } ou null si les horaires sont inconnus. */
export function openAt(src, iso, min) {
  if (min >= 1440) { iso = addDays(iso, Math.floor(min / 1440)); min %= 1440; }
  const a = spansOn(src, iso); if (a === null) return null;
  const y = spansOn(src, addDays(iso, -1)) || [];
  for (const [s, e] of a) if (min >= s && min < e) return { open: true, until: e };
  for (const [, e] of y) if (e > 1440 && min < e - 1440) return { open: true, until: e - 1440 };
  const nx = a.find(([s]) => s > min);
  return { open: false, next: nx ? nx[0] : null, closedToday: !a.length };
}
const FR = [['Mo', 'lundi'], ['Tu', 'mardi'], ['We', 'mercredi'], ['Th', 'jeudi'], ['Fr', 'vendredi'], ['Sa', 'samedi'], ['Su', 'dimanche']];
export const DAYS_FR = FR.map(x => x[1]);
