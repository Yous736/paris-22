/* Partage d'une sortie par lien, import d'adresses, export calendrier. Tout ce qui arrive d'un lien est filtré champ par champ. */
import { isLL, uid, parisToDate, fmtT, parseT, inParis, clamp } from './util.js';
import { newOuting, schedule, CATS } from './plan.js';
const b64 = u8 => btoa(Array.from(u8, c => String.fromCharCode(c)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pipe = async (u8, st) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(st)).arrayBuffer());
const FIELDS = ['kind', 'pid', 'name', 'sub', 'cat', 'll', 't', 'dur', 'o', 'cost', 'a', 'tm', 'h', 'im'];
/* Les notes personnelles, dépenses et l'adresse de départ ne partent pas dans le lien. */
export async function encodeOuting(o) {
  const d = { t: o.title, p: o.people, m: o.mode, d: o.days.map(x => ({ date: x.date, start: x.start, s: x.steps.filter(s => s.kind !== 'depart').map(s => Object.fromEntries(FIELDS.filter(k => s[k] != null && s[k] !== '').map(k => [k, s[k]]))) })) };
  const u = new TextEncoder().encode(JSON.stringify(d)); return typeof CompressionStream === 'undefined' ? 'j' + b64(u) : 'z' + b64(await pipe(u, new CompressionStream('deflate-raw')));
}
const str = (v, n) => String(v ?? '').slice(0, n), num = (v, a, b) => Number.isFinite(v) ? clamp(v, a, b) : null;
export async function decodeOuting(s) {
  if (s.length > 60000) throw new Error('Lien trop long.'); let u = un64(s.slice(1)); if (s[0] === 'z') u = await pipe(u, new DecompressionStream('deflate-raw')); if (u.length > 400000) throw new Error('Lien trop long.');
  const d = JSON.parse(new TextDecoder().decode(u)); if (!Array.isArray(d.d) || !d.d.length) throw new Error('Lien invalide.');
  return newOuting({ title: str(d.t, 80) || 'Sortie reçue', people: num(d.p, 1, 20) || 2, mode: ['car', 'transit', 'bike'].includes(d.m) ? d.m : 'car', draft: false, days: d.d.slice(0, 10).map(x => ({ date: /^\d{4}-\d\d-\d\d$/.test(x.date) ? x.date : null, start: num(x.start, 0, 1440) ?? 600, steps: (Array.isArray(x.s) ? x.s : []).slice(0, 40).map(cleanStep) })) });
}
const cleanStep = s => ({ id: uid('e'), kind: ['parking', 'retour', 'place'].includes(s.kind) ? s.kind : 'place', pid: s.pid ? str(s.pid, 40) : undefined, name: str(s.name, 100) || 'Étape', sub: str(s.sub, 200), cat: CATS[s.cat] ? s.cat : 'lieu', ll: isLL(s.ll) ? s.ll : null, t: num(s.t, 0, 2000), dur: num(s.dur, 0, 900) ?? 45, o: s.o ? str(s.o, 240) : null, cost: num(s.cost, 0, 5000) ?? undefined, a: s.a ? str(s.a, 160) : null, tm: ['walk', 'car', 'transit', 'bike'].includes(s.tm) ? s.tm : undefined, h: num(s.h, 0, 2) || 0, im: s.im ? str(s.im, 240) : null });
/* Anciens liens #p= de la version précédente. */
export function decodeLegacy(s) { const d = JSON.parse(new TextDecoder().decode(un64(s))); if (!Array.isArray(d) || !d.length || d.length > 40) throw new Error('Lien invalide.'); return newOuting({ title: 'Sortie reçue', draft: false, days: [{ date: null, start: parseT(d[0].t) ?? 600, steps: d.filter(x => x.id !== 'depart').map(x => cleanStep({ kind: x.id === 'parking' || x.id === 'retour' ? x.id : 'place', name: x.name, sub: x.sub, ll: x.ll, t: parseT(x.t) })) }] }); }

/* Coordonnées et nom depuis un lien Google Maps, Plans, OpenStreetMap, Waze ou un texte « 48.85, 2.35 ». */
export function parseLink(txt) {
  txt = String(txt || '').trim(); const u = (/https?:\/\/\S+/.exec(txt) || [])[0], dec = s => { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch { return s; } }; let m, ll = null, name = '';
  if (!u) { m = /(-?\d{1,2}\.\d{3,})\s*[,; ]\s*(-?\d{1,3}\.\d{3,})/.exec(txt); return m ? { ll: [+m[1], +m[2]], name: '' } : { query: txt }; }
  const before = txt.slice(0, txt.indexOf(u)).trim(); if (/maps\.app\.goo\.gl|goo\.gl\/maps|share\.google|vm\.tiktok|instagram\.com|tiktok\.com/.test(u)) return { short: true, url: u, social: /tiktok|instagram/.test(u), query: before.split('\n')[0] || '' };
  if ((m = /!3d(-?[\d.]+)!4d(-?[\d.]+)/.exec(u)) || (m = /[?&](?:q|query|ll|sll|daddr|destination|center|coordinate)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i.exec(u)) || (m = /[?&]mlat=(-?[\d.]+)&mlon=(-?[\d.]+)/.exec(u)) || (m = /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(u)) || (m = /#map=[\d.]+\/(-?[\d.]+)\/(-?[\d.]+)/.exec(u))) ll = [+m[1], +m[2]];
  if ((m = /\/place\/([^/@?]+)/.exec(u))) name = dec(m[1]); else if ((m = /[?&](?:q|query|name|address)=([^&]+)/.exec(u)) && !/^-?\d+\.\d+/.test(dec(m[1]))) name = dec(m[1]);
  if (ll && !isLL(ll)) ll = null; return ll || name ? { ll, name, query: name, url: u } : { url: u, query: before, unknown: true };
}
const ics = s => String(s || '').replace(/\\/g, '\\\\').replace(/[,;]/g, '\\$&').replace(/\n/g, '\\n');
export function toICS(o, prof) {
  const f = (iso, m) => parisToDate(iso, m).toISOString().replace(/[-:]|\.\d{3}/g, ''), L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Paris//Sorties//FR', 'CALSCALE:GREGORIAN'];
  o.days.forEach((d, i) => { if (!d.date) return; schedule(o, i, prof).items.forEach(it => { if (it.st.skip) return; L.push('BEGIN:VEVENT', `UID:${o.id}-${it.st.id}@paris`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')}`, `DTSTART:${f(d.date, it.at)}`, `DTEND:${f(d.date, Math.max(it.end, it.at + 5))}`, `SUMMARY:${ics(it.st.name)}`, `LOCATION:${ics(it.st.a || it.st.sub)}`, ...(it.st.ll ? [`GEO:${it.st.ll[0]};${it.st.ll[1]}`] : []), 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${ics(it.st.name)}`, 'TRIGGER:-PT15M', 'END:VALARM', 'END:VEVENT'); }); });
  return L.concat('END:VCALENDAR').map(x => x.replace(/(.{70})(?=.)/g, '$1\r\n ')).join('\r\n');
}
export const inRange = inParis;
