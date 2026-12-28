/* Démarrage, routes, thème. */
import { $, morph, initSheet, drawSheet, sheetOpen, close, toast, A, html, icon } from './ui.js';
import { S, load, save, onChange } from './store.js'; import * as D from './data.js'; import * as N from './services.js'; import * as M from './map.js';
import { U, go, setDraw, theme, onScheme } from './core.js'; import { home, explore, favs } from './views-main.js'; import { outings, one, live, dragging } from './views-outing.js'; import { carte, mobility, chat, settings, received, welcome } from './views-more.js'; import { initDock } from './dock.js';

const R = { accueil: [home, 'accueil', 'Accueil'], carte: [carte, 'carte', 'Carte'], explorer: [explore, 'explorer', 'Explorer'], sorties: [outings, 'sorties', 'Mes sorties'], sortie: [one, 'sorties', 'Sortie'], favoris: [favs, 'favoris', 'Favoris'], mobilite: [mobility, 'sorties', 'Mobilité'], assistant: [chat, 'accueil', 'Assistant'], reglages: [settings, 'accueil', 'Profil'], recu: [received, 'sorties', 'Sortie reçue'] };
A.go = d => { if (sheetOpen()) close(true); go(d.v); };
const view = () => $('#view'); let cur = null, path = '', setTab = () => {}, raf = 0; const pos = {};
function parse() { const h = location.hash.replace(/^#\/?/, '').split('?')[0], a = h.split('/'); let r = R[a[0]] || R.accueil, args = a.slice(1); if (a[0] === 'sortie' && a[2] === 'live') r = [live, 'sorties', 'En route', 1]; return { r, args, h: h || 'accueil' }; }
function draw(top) {
  if (dragging()) return; const { r, args, h } = parse(), fresh = h !== path, v = r[0], el = view();
  if (fresh) { if (cur) { pos[path] = scrollY; cur.unmount?.(); } path = h; cur = v; M.park(); el.innerHTML = ''; }
  document.documentElement.dataset.theme = theme(); $('meta[name=theme-color]').content = theme() === 'dark' ? '#0f1218' : '#f4f4f2';
  el.classList.toggle('full', !!v.full); const nd = !!(v.nodock || r[3]); el.classList.toggle('nodock', nd); $('#dock').classList.toggle('off', nd); $('#dock').inert = nd || sheetOpen();
  try { morph(el, v.render(args)); } catch (e) { console.error(e); el.innerHTML = String(html`<div class="empty" style="padding-top:120px"><h3>Cet écran a planté</h3><p>Tes données sont intactes.</p><button class="btn" data-a="reload">Recharger</button></div>`); }
  if (fresh) { document.title = r[2] + ', Paris'; el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); setTimeout(() => el.classList.remove('enter'), 460); setTab(r[1]); }
  v.mount?.(args, fresh); if (fresh || top === true) scrollTo(0, fresh ? (back ? pos[h] || 0 : 0) : 0); back = false;
}
A.reload = () => location.reload();
let back = false; addEventListener('popstate', () => { back = true; });
const later = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; draw(); if (sheetOpen()) drawSheet(); }); };
addEventListener('hashchange', () => { if (sheetOpen()) close(true); legacy(); draw(); });
/* Anciens liens de partage (#p=…). */
const legacy = () => { const m = /^#p=(.+)$/.exec(location.hash); if (m) history.replaceState(null, '', '#/recu/L' + m[1]); };

async function boot() {
  await load(); setDraw(top => top ? draw(top) : later()); onChange(later); N.onNet(later); D.onData(later); initSheet(); legacy(); setTab = initDock($('#dock'), t => { if (sheetOpen()) close(true); if (t === 'explorer' && path === 'explorer') { U.x.q = ''; U.x.cat = 'all'; } go(t); });
  onScheme(later); addEventListener('online', () => N.retry()); addEventListener('offline', () => toast('Hors connexion. Tes sorties restent disponibles.'));
  setInterval(() => document.visibilityState === 'visible' && later(), 60000); document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && later());
  const vv = window.visualViewport; if (vv) vv.addEventListener('resize', () => document.documentElement.style.setProperty('--kb', Math.max(0, innerHeight - vv.height - vv.offsetTop) + 'px'));
  try { const r = await fetch('data/photos.json'); if (r.ok) D.setLocal(await r.json()); } catch {}
  try { await D.loadCore(); } catch { toast('Les lieux ne sont pas encore téléchargés. Reconnecte-toi une fois.'); }
  draw(); if (!S.profile.welcomed && !location.hash.startsWith('#/recu')) welcome();
  const idle = window.requestIdleCallback || (f => setTimeout(f, 1200)); idle(() => { D.need('food'); D.need('shop'); });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').then(r => { r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast('Nouvelle version prête', 'Ouvrir', () => location.reload()); }); }); }).catch(() => {});
}
boot();
