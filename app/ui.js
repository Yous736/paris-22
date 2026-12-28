/* Interface : rendu par morphing, feuilles, messages, actions déléguées. */
import morphdom from '../vendor/morphdom.js';
import { html, raw, esc, euro, arrName, fmtT, fmtDist, hav } from './util.js';
import { icon } from './icons.js';
import { CATS } from './plan.js';
import * as D from './data.js';
import { isFav, S } from './store.js';
import { openAt } from './hours.js';
import { parisNow } from './util.js';
export { html, icon };
export const $ = (s, r = document) => r.querySelector(s);

/* data-keep : zone gérée à la main (carte). Champ en cours de saisie : jamais écrasé. */
export function morph(el, content) {
  const n = el.cloneNode(false); n.innerHTML = String(content);
  morphdom(el, n, { childrenOnly: true, getNodeKey: x => x.id || (x.dataset && x.dataset.k) || undefined, onBeforeElUpdated: (a, b) => { if (a.dataset && 'keep' in a.dataset) return false; if (a === document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return false; if (a.tagName === 'IMG' && a.getAttribute('src') === b.getAttribute('src')) { b.removeAttribute('data-w'); if (a.hasAttribute('data-w')) b.setAttribute('data-w', ''); } if (a.tagName === 'INPUT' && a.type !== 'checkbox' && a.dataset.live === undefined && b.hasAttribute('value')) a.value = b.getAttribute('value'); return !a.isEqualNode(b); } });
}

/* ---------- Actions déléguées : data-a="nom" ---------- */
export const A = {}, I = {}, F = {};
export const act = o => Object.assign(A, o);
let blocked = 0; export const blockClicks = () => { blocked = Date.now() + 350; };
addEventListener('click', e => { if (Date.now() < blocked) { e.preventDefault(); e.stopPropagation(); return; } const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const f = A[b.dataset.a]; if (f) { if (b.tagName !== 'A') e.preventDefault(); f(b.dataset, b, e); } }, true);
addEventListener('input', e => { const f = I[e.target.dataset?.i]; if (f && e.target.type !== 'time' && e.target.type !== 'date') f(e.target.value, e.target.dataset, e.target); });
addEventListener('change', e => { const f = I[e.target.dataset?.i]; if (f && (/^(time|date|file)$/.test(e.target.type) || e.target.tagName === 'SELECT')) f(e.target.value, e.target.dataset, e.target); });
addEventListener('submit', e => { e.preventDefault(); const f = F[e.target.dataset.f]; if (f) f(Object.fromEntries(new FormData(e.target)), e.target); });
/* Images : apparition douce, retrait propre si la photo ne charge pas. */
document.addEventListener('load', e => { if (e.target.tagName === 'IMG') e.target.removeAttribute('data-w'); }, true);
const dead = new Set(); export const isDead = u => dead.has(u);
document.addEventListener('error', e => { const t = e.target; if (t.tagName === 'IMG' && t.src) { dead.add(t.getAttribute('src')); t.remove(); } }, true);

/* ---------- Feuilles ---------- */
const stack = []; let lastFocus = null, closing = 0;
export function sheet(fn, o = {}) { if (!stack.length) lastFocus = document.activeElement; if (o.replace) stack.pop(); stack.push({ fn, ...o }); clearTimeout(closing); $('#toast').classList.remove('on'); drawSheet(true); $('#scrim').classList.add('on'); $('#sheet').classList.add('on'); $('#view').inert = true; $('#dock').inert = true; if (!o.replace) setTimeout(() => $('#sheet .sc')?.focus({ preventScroll: true }), 50); }
export function drawSheet(fresh) { const s = stack[stack.length - 1]; if (!s) return; const box = $('#sheet .sc'), y = box.scrollTop, c = s.fn(); if (c === null) return close(); if (fresh) { box.innerHTML = String(c); box.scrollTop = 0; } else { morph(box, c); box.scrollTop = y; } s.mount?.(box, fresh); }
export function close(all) { const s = stack.pop(); s?.onClose?.(); if (all) stack.length = 0; if (stack.length) return drawSheet(true); $('#scrim').classList.remove('on'); $('#sheet').classList.remove('on'); $('#view').inert = false; $('#dock').inert = false; closing = setTimeout(() => { if (!stack.length) $('#sheet .sc').innerHTML = ''; }, 420); lastFocus?.focus?.({ preventScroll: true }); }
export const sheetOpen = () => stack.length > 0;
A.close = () => close(); A.closeAll = () => close(true);
export function initSheet() {
  $('#scrim').onclick = () => close(); addEventListener('keydown', e => { if (e.key === 'Escape' && stack.length) close(); });
  const sh = $('#sheet'), g = $('#sheet .grab'); let y0 = null, dy = 0, t0 = 0;
  g.onpointerdown = e => { y0 = e.clientY; t0 = Date.now(); dy = 0; g.setPointerCapture(e.pointerId); sh.style.transition = 'none'; }; g.onpointermove = e => { if (y0 === null) return; dy = e.clientY - y0; sh.style.transform = `translateY(${dy > 0 ? dy : dy * .15}px)`; };
  g.onpointerup = g.onpointercancel = () => { if (y0 === null) return; y0 = null; sh.style.transition = ''; sh.style.transform = ''; if (dy > 110 || (dy > 25 && dy / (Date.now() - t0) > .5)) close(); };
}
let tt = 0; export function toast(msg, label, fn) { const t = $('#toast'); t.innerHTML = String(html`<span>${msg}</span>${label ? html`<button>${label}</button>` : ''}`); if (label) t.lastElementChild.onclick = () => { t.classList.remove('on'); fn(); }; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), label ? 6500 : 3200); }
export function confirmSheet(title, text, label, fn, bad = true) { A._yes = () => { close(); fn(); }; sheet(() => html`<h2>${title}</h2><p class="muted">${text}</p><div class="foot"><button class="btn alt" data-a="close">Annuler</button><button class="btn ${bad ? 'bad' : ''}" data-a="_yes">${label}</button></div>`); }

/* ---------- Briques réutilisées ---------- */
export const plaque = ar => ar ? html`<span class="plaque">${arrName(ar)}</span>` : '';
export const pic = (p, cls = '', w = 500, alt = '') => { const u = typeof p === 'string' ? p : D.photo(p, w); return html`<span class="pic ${cls}" style="display:block"><span class="none">${icon((CATS[p?.c] || CATS.lieu).i, 'l')}</span>${u && !dead.has(u) ? html`<img src="${u}" alt="${alt}" loading="lazy" decoding="async" data-w>` : ''}</span>`; };
export const hasPic = p => { const u = D.photo(p, 500); return !!u && !dead.has(u); };
export const openTag = (p, at) => { const n = parisNow(), o = openAt(p.o, at?.date || n.date, at?.min ?? n.min); return !o ? '' : o.open ? html`<span class="tag b">${o.until - (at?.min ?? n.min) > 1200 ? 'Ouvert' : `Ouvert jusqu'à ${fmtT(o.until)}`}</span>` : html`<span class="tag">${o.next != null ? `Ouvre à ${fmtT(o.next)}` : 'Fermé'}</span>`; };
export const heart = p => html`<button class="rb ${isFav(p.id) ? 'on' : ''}" data-a="fav" data-id="${p.id}" aria-label="${isFav(p.id) ? 'Retirer des favoris' : 'Ajouter aux favoris'}" aria-pressed="${isFav(p.id)}">${icon(isFav(p.id) ? 'heartOn' : 'heart')}</button>`;
export const card = (p, o = {}) => html`<div class="pc ${o.tall ? 'tall' : ''}" data-k="c${p.id}"><div class="pwrap"><button class="tap" data-a="place" data-id="${p.id}">${pic(p, '', 500, '')}<b>${p.n}</b><span class="rowf">${plaque(p.ar)}<span class="clip">${o.meta || D.describe(p)}</span></span></button>${heart(p)}</div></div>`;
export const line = (p, o = {}) => html`<button class="li" data-k="l${p.id}" data-a="${o.a || 'place'}" data-id="${p.id}">${hasPic(p) ? pic(p, '', 250) : html`<span class="gl">${icon((CATS[p.c] || CATS.lieu).i)}</span>`}<span class="grow"><b>${p.n}</b><span class="sub">${o.sub || (p.s === 'adresse' ? p.a : D.describe(p))}</span><span class="meta">${plaque(p.ar)}${o.near ? html`<span>${fmtDist(hav(o.near, p.ll))}</span>` : ''}${o.open === false ? '' : openTag(p, o.at)}${p.h ? html`<span class="tag">Halal${p.h === 2 ? '' : ' signalé'}</span>` : ''}${o.extra || ''}</span></span>${o.end ?? icon('next', 's')}</button>`;
export const sw = (a, on, label, sub, d = {}) => html`<button class="li" role="switch" aria-checked="${!!on}" data-a="${a}" ${raw(Object.entries(d).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' '))}><span class="grow"><b>${label}</b>${sub ? html`<span class="sub">${sub}</span>` : ''}</span><span class="sw"></span></button>`;
export const stepper = (a, val, d = {}) => { const x = raw(Object.entries(d).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')); return html`<div class="step"><button type="button" class="rb" data-a="${a}" data-n="-1" ${x} aria-label="Moins">${icon('minus')}</button><b>${val}</b><button type="button" class="rb" data-a="${a}" data-n="1" ${x} aria-label="Plus">${icon('plus')}</button></div>`; };
export const seg = (a, opts, cur, d = {}) => html`<div class="seg">${opts.map(([v, l]) => html`<button type="button" data-a="${a}" data-v="${v}" ${raw(Object.entries(d).map(([k, z]) => `data-${k}="${esc(z)}"`).join(' '))} aria-pressed="${String(v) === String(cur)}">${l}</button>`)}</div>`;
export const netline = r => r.error ? html`<p class="net">${icon('offline', 's')}<span class="grow">${r.error}${r.data ? ' Dernières données gardées.' : ''}</span><button class="link" data-a="retry">Réessayer</button></p>` : '';
export const head = (t, l, a, d = '') => html`<div class="head"><h2>${t}</h2>${l ? html`<button class="link" data-a="${a}" data-v="${d}">${l}</button>` : ''}</div>`;
export const people = n => n + (n > 1 ? ' personnes' : ' personne');
export const cost = b => b.total ? (b.est ? '≈ ' : '') + euro(Math.round(b.total)) : 'Aucun coût saisi';
