/* Carte immersive : fond vectoriel OpenFreeMap dessiné aux couleurs de l'appli (clair et sombre), bâtiments 3D, ou satellite Esri.
   Une seule carte pour toute l'appli : elle change de conteneur au lieu d'être recréée. */
import { iconPath } from './icons.js';
import { CATS } from './plan.js';
let ml = null, map = null, host = null, ready = false, theme = '', kind = '', pending = [], handlers = {}, marks = [], fail = null, me = null;
const FR = ['coalesce', ['get', 'name:fr'], ['get', 'name']];
const PAL = {
  light: { bg: '#f3f2ef', land: '#eeedea', park: '#dbe8d3', water: '#a9cdf0', wtxt: '#3b6ea5', road: '#ffffff', case: '#dcdad5', main: '#ffffff', hw: '#ffe9b8', rail: '#cfccc6', bld: '#e4e2dd', bld3: '#dedbd5', txt: '#3c4150', halo: '#ffffff', sub: '#7a7f8c', route: '#0b49d1', routeCase: '#ffffff' },
  dark: { bg: '#12151c', land: '#161a22', park: '#18261f', water: '#16304f', wtxt: '#7fb0e6', road: '#2a303c', case: '#0e1117', main: '#353d4c', hw: '#4a4a3a', rail: '#2a2f3a', bld: '#1c212b', bld3: '#262d3a', txt: '#d3d8e4', halo: '#0e1117', sub: '#8a92a3', route: '#6f9dff', routeCase: '#0e1117' }
};
const w = (...s) => ['interpolate', ['exponential', 1.5], ['zoom'], ...s];
function style(t, k) {
  const c = PAL[t], font = ['Noto Sans Regular'], bold = ['Noto Sans Bold'], S = 'v', road = (id, cls, col, wd, min = 0) => [{ id: id + '-c', type: 'line', source: S, 'source-layer': 'transportation', minzoom: Math.max(min, 12), filter: ['match', ['get', 'class'], cls, true, false], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.case, 'line-width': wd.map((x, i) => i > 3 && i % 2 === 0 ? x + 1.6 : x) } }, { id, type: 'line', source: S, 'source-layer': 'transportation', minzoom: min, filter: ['match', ['get', 'class'], cls, true, false], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': col, 'line-width': wd } }];
  const txt = (o, col, sz) => ({ layout: { 'text-field': FR, 'text-font': font, 'text-size': sz, ...o }, paint: { 'text-color': col, 'text-halo-color': c.halo, 'text-halo-width': 1.4 } });
  const base = { version: 8, light: { anchor: 'viewport', color: '#ffffff', intensity: .22 }, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf', sources: { v: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } } };
  if (k === 'sat') { base.sources.sat = { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 19, attribution: 'Imagerie © Esri, Maxar' }; const L = PAL.dark; base.layers = [{ id: 'sat', type: 'raster', source: 'sat' }, { id: 'rn', type: 'symbol', source: S, 'source-layer': 'transportation_name', minzoom: 14, layout: { 'text-field': FR, 'text-font': font, 'text-size': 11.5, 'symbol-placement': 'line' }, paint: { 'text-color': '#fff', 'text-halo-color': 'rgba(0,0,0,.75)', 'text-halo-width': 1.3 } }, { id: 'pl', type: 'symbol', source: S, 'source-layer': 'place', layout: { 'text-field': FR, 'text-font': bold, 'text-size': w(10, 12, 15, 15) }, paint: { 'text-color': '#fff', 'text-halo-color': 'rgba(0,0,0,.75)', 'text-halo-width': 1.4 } }]; return base; }
  base.layers = [
    { id: 'bg', type: 'background', paint: { 'background-color': c.bg } }, { id: 'lu', type: 'fill', source: S, 'source-layer': 'landuse', paint: { 'fill-color': c.land, 'fill-opacity': .6 } },
    { id: 'lc', type: 'fill', source: S, 'source-layer': 'landcover', filter: ['match', ['get', 'class'], ['grass', 'wood'], true, false], paint: { 'fill-color': c.park, 'fill-opacity': .85 } }, { id: 'pk', type: 'fill', source: S, 'source-layer': 'park', paint: { 'fill-color': c.park, 'fill-opacity': .5 } },
    { id: 'wa', type: 'fill', source: S, 'source-layer': 'water', filter: ['!=', ['get', 'brunnel'], 'tunnel'], paint: { 'fill-color': c.water } }, { id: 'ww', type: 'line', source: S, 'source-layer': 'waterway', filter: ['!=', ['get', 'brunnel'], 'tunnel'], paint: { 'line-color': c.water, 'line-width': w(12, 1, 17, 5) } },
    { id: 'b2', type: 'fill', source: S, 'source-layer': 'building', minzoom: 13.5, maxzoom: 15, paint: { 'fill-color': c.bld, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13.5, 0, 14.5, 1] } },
    { id: 'pa', type: 'line', source: S, 'source-layer': 'transportation', minzoom: 15, filter: ['match', ['get', 'class'], ['path', 'pedestrian'], true, false], paint: { 'line-color': c.road, 'line-width': w(15, 1, 18, 5) } },
    ...road('r3', ['minor', 'service'], c.road, w(12.5, .4, 14, 2, 18, 12), 12.5), ...road('r2', ['secondary', 'tertiary'], c.main, w(11, .8, 14, 4, 18, 18), 10), ...road('r1', ['primary', 'trunk'], c.main, w(9, .8, 14, 5.5, 18, 22), 8), ...road('r0', ['motorway'], c.hw, w(7, 1, 14, 6, 18, 24)),
    { id: 'ra', type: 'line', source: S, 'source-layer': 'transportation', minzoom: 12, filter: ['all', ['match', ['get', 'class'], ['rail'], true, false], ['!=', ['get', 'brunnel'], 'tunnel']], paint: { 'line-color': c.rail, 'line-width': 1.2 } },
    { id: 'b3', type: 'fill-extrusion', source: S, 'source-layer': 'building', minzoom: 14.7, filter: ['!=', ['get', 'hide_3d'], true], paint: { 'fill-extrusion-color': c.bld3, 'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14.7, 0, 15.6, ['coalesce', ['get', 'render_height'], 12]], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': .82, 'fill-extrusion-vertical-gradient': true } },
    { id: 'wn', type: 'symbol', source: S, 'source-layer': 'waterway', minzoom: 12, filter: ['==', ['get', 'class'], 'river'], ...txt({ 'symbol-placement': 'line', 'text-letter-spacing': .12 }, c.wtxt, 13) }, { id: 'rn', type: 'symbol', source: S, 'source-layer': 'transportation_name', minzoom: 14, ...txt({ 'symbol-placement': 'line' }, c.sub, 11.5) },
    { id: 'pn', type: 'symbol', source: S, 'source-layer': 'park', minzoom: 13.5, filter: ['==', ['geometry-type'], 'Point'], ...txt({ 'text-max-width': 7 }, t === 'light' ? '#4c7a45' : '#83b57b', 11.5) },
    { id: 'mt', type: 'symbol', source: S, 'source-layer': 'poi', minzoom: 14.2, filter: ['all', ['==', ['get', 'class'], 'railway'], ['match', ['get', 'subclass'], ['subway', 'station'], true, false]], layout: { 'text-field': ['concat', 'M  ', FR], 'text-font': bold, 'text-size': 11, 'text-max-width': 9 }, paint: { 'text-color': c.wtxt, 'text-halo-color': c.halo, 'text-halo-width': 1.4 } },
    { id: 'pl', type: 'symbol', source: S, 'source-layer': 'place', filter: ['match', ['get', 'class'], ['suburb', 'quarter', 'neighbourhood', 'town', 'village'], true, false], minzoom: 11, maxzoom: 15.5, ...txt({ 'text-max-width': 7, 'text-font': bold }, c.sub, w(11, 10.5, 15, 13)) }, { id: 'pc', type: 'symbol', source: S, 'source-layer': 'place', filter: ['==', ['get', 'class'], 'city'], maxzoom: 13.2, ...txt({ 'text-font': bold }, c.txt, w(8, 14, 13, 24)) }];
  return base;
}
/* Repères dessinés à la volée avec les pictogrammes de l'appli. */
function pin(name, glyph, fill, fg, ring) {
  if (map.hasImage(name)) return Promise.resolve(); const z = 72, img = new Image(z, z);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${z}" height="${z}" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" fill="${fill}" stroke="${ring}" stroke-width="2.4"/><g transform="translate(8.6 8.6) scale(.783)" fill="none" stroke="${fg}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" color="${fg}">${iconPath(glyph)}</g></svg>`;
  return new Promise(ok => { img.onload = () => { if (map && !map.hasImage(name)) map.addImage(name, img, { pixelRatio: 2 }); ok(); }; img.onerror = ok; img.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(svg); });
}
async function layers() {
  const c = PAL[kind === 'sat' ? 'dark' : theme], dk = theme === 'dark';
  const E = { type: 'FeatureCollection', features: [] };
  for (const s of ['route', 'spots', 'me']) if (!map.getSource(s)) map.addSource(s, s === 'spots' ? { type: 'geojson', data: E, cluster: true, clusterRadius: 44, clusterMaxZoom: 15 } : { type: 'geojson', data: E });
  const add = l => { if (!map.getLayer(l.id)) map.addLayer(l); }, rr = { 'line-cap': 'round', 'line-join': 'round' }, col = ['coalesce', ['get', 'c'], kind === 'sat' ? '#4d8bff' : c.route];
  add({ id: 'rt-c', type: 'line', source: 'route', layout: rr, paint: { 'line-color': kind === 'sat' ? '#fff' : c.routeCase, 'line-width': 9 } });
  add({ id: 'rt-s', type: 'line', source: 'route', filter: ['!=', ['get', 'm'], 'walk'], layout: rr, paint: { 'line-color': col, 'line-width': 5 } });
  add({ id: 'rt-w', type: 'line', source: 'route', filter: ['==', ['get', 'm'], 'walk'], layout: rr, paint: { 'line-color': col, 'line-width': 4.5, 'line-dasharray': [.1, 1.7] } });
  add({ id: 'me-h', type: 'circle', source: 'me', paint: { 'circle-radius': 18, 'circle-color': c.route, 'circle-opacity': .18 } }); add({ id: 'me-d', type: 'circle', source: 'me', paint: { 'circle-radius': 7, 'circle-color': '#0b6bff', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 } });
  const blue = dk ? '#3c6fe8' : '#0b49d1', ink = dk ? '#3a4354' : '#454d5e';
  await Promise.all([...Object.entries(CATS).flatMap(([k, v]) => [pin(`p-${k}`, v.i, k === 'parking' ? blue : ink, '#fff', '#fff'), pin(`s-${k}`, v.i, '#fff', blue, blue)]), pin('p-velib', 'bike', ink, '#fff', '#fff'), pin('s-velib', 'bike', '#fff', blue, blue)]);
  if (!map) return;
  add({ id: 'cl', type: 'circle', source: 'spots', filter: ['has', 'point_count'], paint: { 'circle-color': dk ? '#232a37' : '#ffffff', 'circle-stroke-color': blue, 'circle-stroke-width': 2, 'circle-radius': ['interpolate', ['linear'], ['get', 'point_count'], 2, 15, 80, 24, 600, 32] } });
  add({ id: 'cn', type: 'symbol', source: 'spots', filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-allow-overlap': true }, paint: { 'text-color': dk ? '#cfe0ff' : blue } });
  add({ id: 'sp', type: 'symbol', source: 'spots', filter: ['!', ['has', 'point_count']], layout: { 'icon-image': ['concat', ['case', ['==', ['get', 'sel'], 1], 's-', 'p-'], ['get', 'c']], 'icon-allow-overlap': true, 'icon-size': ['case', ['==', ['get', 'sel'], 1], 1.18, .92], 'symbol-sort-key': ['get', 'sel'], 'text-field': ['step', ['zoom'], '', 15.3, ['get', 'n']], 'text-font': ['Noto Sans Bold'], 'text-size': 11.5, 'text-offset': [0, 1.55], 'text-anchor': 'top', 'text-optional': true, 'text-max-width': 9 }, paint: { 'text-color': kind === 'sat' ? '#fff' : c.txt, 'text-halo-color': kind === 'sat' ? 'rgba(0,0,0,.8)' : c.halo, 'text-halo-width': 1.4 } });
}
export const isReady = () => ready; export const failed = () => fail; export const raw = () => map; export const on = h => { handlers = h || {}; };
export function park() { if (host && host.parentNode) { host.remove(); } }
export async function show(box, o = {}) {
  if (!box) return; if (!host) { host = document.createElement('div'); host.className = 'maphost'; }
  if (host.parentNode !== box) box.appendChild(host); const t = o.theme || 'light', k = o.kind || 'plan';
  if (!map) {
    if (map === null && host.dataset.b) return; host.dataset.b = 1;
    try {
      ml = await import('../vendor/maplibre-gl.mjs'); ml.setWorkerUrl?.(new URL('../vendor/maplibre-gl-worker.mjs', import.meta.url).href); theme = t; kind = k;
      map = new ml.Map({ container: host, style: style(t, k), center: o.center || [2.345, 48.861], zoom: o.zoom || 12.6, pitch: o.pitch || 0, bearing: 0, minZoom: 8, maxZoom: 19, maxBounds: [[1.7, 48.45], [3.2, 49.2]], attributionControl: false, fadeDuration: 150, dragRotate: true });
      map.on('style.load', async () => { await layers(); ready = true; const p = pending; pending = []; p.forEach(f => f()); });
      map.on('click', e => { const f = map.queryRenderedFeatures([[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]], { layers: ['sp', 'cl'].filter(l => map.getLayer(l)) }); const s = f.find(x => x.layer.id === 'sp'); if (s) return handlers.pick?.(s.properties.id); if (f[0]) { map.getSource('spots').getClusterExpansionZoom(f[0].properties.cluster_id).then(z => map.easeTo({ center: f[0].geometry.coordinates, zoom: z + .3 })); return; } handlers.blank?.(); });
      map.on('moveend', e => { handlers.move?.(!!e.originalEvent); }); map.on('error', () => {});
    } catch (e) { fail = "La carte ne peut pas s'afficher sur cet appareil."; map = null; delete host.dataset.b; handlers.fail?.(); return; }
  } else if (t !== theme || k !== kind) { theme = t; kind = k; ready = false; const keep = last; map.setStyle(style(t, k), { diff: false }); pending.push(() => { if (keep.route) setRoute(keep.route); if (keep.spots) setSpots(...keep.spots); if (keep.me) setMe(keep.me); }); }
  map?.resize(); requestAnimationFrame(() => map && map.resize());
}
const last = {}; const when = f => { if (ready) f(); else pending.push(f); };
const pt = (ll, p) => ({ type: 'Feature', properties: p, geometry: { type: 'Point', coordinates: [ll[1], ll[0]] } });
export function setSpots(list, sel) { last.spots = [list, sel]; when(() => map.getSource('spots')?.setData({ type: 'FeatureCollection', features: list.map(p => pt(p.ll, { id: p.id, c: p.c, n: p.n, sel: p.id === sel ? 1 : 0 })) })); }
export function setRoute(lines) { last.route = lines; when(() => map.getSource('route')?.setData({ type: 'FeatureCollection', features: lines.filter(l => l.geo.length > 1).map(l => ({ type: 'Feature', properties: { m: l.mode, ...(l.c ? { c: l.c } : {}) }, geometry: { type: 'LineString', coordinates: l.geo.map(p => [p[1], p[0]]) } })) })); }
export function setMe(ll) { last.me = ll; me = ll; when(() => map.getSource('me')?.setData({ type: 'FeatureCollection', features: ll ? [pt(ll, {})] : [] })); }
/* Étapes numérotées : éléments DOM, le style vit sur l'enfant (MapLibre pilote le transform du parent). */
export function setStops(stops, sel, cb) { when(() => { marks.forEach(m => m.remove()); marks = stops.map(s => { const w = document.createElement('div'), b = document.createElement('button'); b.className = `stop ${s.done ? 'done' : ''} ${s.id === sel ? 'sel' : ''}`; b.textContent = s.n; b.setAttribute('aria-label', s.name); b.onclick = e => { e.stopPropagation(); cb?.(s.id); }; w.appendChild(b); return new ml.Marker({ element: w }).setLngLat([s.ll[1], s.ll[0]]).addTo(map); }); }); }
export function fly(ll, zoom = 16, pad = {}) { when(() => map.flyTo({ center: [ll[1], ll[0]], zoom: Math.max(map.getZoom(), zoom), padding: { top: 0, bottom: 0, left: 0, right: 0, ...pad }, duration: calm() ? 0 : 900, essential: true })); }
export function fit(pts, pad, max = 16) { if (!pts.length) return; when(() => { const b = new ml.LngLatBounds(); pts.forEach(p => b.extend([p[1], p[0]])); map.fitBounds(b, { padding: pad, maxZoom: max, duration: calm() ? 0 : 700, pitch: map.getPitch(), bearing: map.getBearing() }); }); }
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const center = () => map ? [map.getCenter().lat, map.getCenter().lng] : null; export const zoomBy = d => map?.zoomTo(map.getZoom() + d);
export function tilt() { if (!map) return false; const up = map.getPitch() < 20; map.easeTo({ pitch: up ? 58 : 0, bearing: up ? -18 : 0, zoom: up ? Math.max(map.getZoom(), 15.4) : map.getZoom(), duration: calm() ? 0 : 900 }); return up; }
