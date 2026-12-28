/* État d'écran partagé, navigation, position. Les vues importent ce module, main.js le branche. */
import { S } from './store.js'; import { isLL } from './util.js'; import * as M from './map.js'; import { toast } from './ui.js';
export const U = { m: { cat: 'all', sel: null, extra: null, focus: null, oid: null, q: '', key: '', area: null }, a: { oid: null }, day: { id: null, di: 0 }, mo: {} };
let draw = () => {}; export const setDraw = f => { draw = f; };
export const render = top => draw(top);
export const go = (p, replace) => { const h = '#/' + p; if (location.hash === h) return draw(true); replace ? location.replace(h) : location.hash = h; };
let me = null, watch = 0; export const here = () => me && Date.now() - me.at < 9e5 ? me.ll : null;
const got = p => { const first = !me; me = { ll: [p.coords.latitude, p.coords.longitude], at: Date.now(), acc: p.coords.accuracy }; M.setMe(me.ll); if (first || /live$/.test(location.hash)) draw(); };
/* La position n'est demandée que sur un geste, ne quitte pas le téléphone sauf pour calculer un trajet demandé. */
export function locate() {
  return new Promise(ok => { if (!navigator.geolocation) { toast('Localisation indisponible.'); return ok(null); }
    navigator.geolocation.getCurrentPosition(p => { got(p); if (!watch) watch = navigator.geolocation.watchPosition(got, () => {}, { enableHighAccuracy: true, maximumAge: 15000 }); ok(me.ll); },
      e => { toast(e.code === 1 ? 'Localisation refusée. Autorise-la dans les réglages du navigateur.' : 'Position introuvable, réessaie dehors.'); ok(null); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }); });
}
const dk = matchMedia('(prefers-color-scheme: dark)'); export const theme = () => S.profile.theme === 'auto' ? (dk.matches ? 'dark' : 'light') : S.profile.theme;
export const onScheme = f => dk.addEventListener('change', f);
export const mapOpts = () => ({ theme: theme(), kind: S.profile.mapStyle });
