import test from 'node:test'; import assert from 'node:assert/strict';
import { spansOn, openAt, parseHours, holidays } from '../app/hours.js';
import { fmtT, parseT, parisToDate, addDays, html, safeUrl, decodePoly, relDate, euro } from '../app/util.js';
import { schedule, optimize, parkCost, parkedFor, budget, duplicate, status, leaveBy, legMode } from '../app/plan.js';
const prof = { maxWalk: 18, margin: 40, budgetMeal: 35 };
const st = (id, ll, o = {}) => ({ id, kind: 'place', name: id, ll, t: null, dur: 30, ...o });

test('horaires simples, coupure, nuit, fermetures', () => {
  assert.deepEqual(spansOn('Mo-Fr 09:00-12:00,14:00-18:00; Sa 10:00-12:00', '2026-12-28'), [[540, 720], [840, 1080]]);
  assert.deepEqual(spansOn('Mo-Sa 10:00-19:00; Su off', '2026-12-27'), []);
  assert.equal(openAt('Mo-Su 18:00-02:00', '2026-12-29', 60).open, true);
  assert.equal(openAt('Mo-Su 18:00-02:00', '2026-12-28', 1470).open, true);
  assert.equal(openAt('We-Mo 09:00-18:00', '2026-12-29', 600).open, false);
  assert.equal(openAt('24/7', '2026-12-29', 600).open, true);
  assert.equal(openAt('Tu-Su 10:00-18:00', '2026-12-29', 500).next, 600);
});
test('horaires : règles fériés, mois, virgule entre jours', () => {
  assert.deepEqual(spansOn('Mo-Su 10:00-18:00; PH off', '2027-01-01'), []);
  assert.deepEqual(spansOn('Apr-Oct: Mo-Su 08:00-20:00; Nov-Mar: Mo-Su 08:00-17:00', '2026-12-28'), [[480, 1020]]);
  assert.deepEqual(spansOn('Mo-Fr 08:00-20:00, Sa 09:00-19:00', '2026-12-26'), [[540, 1140]]);
  assert.ok(holidays(2027).has('2027-03-29'));
});
test('horaires inconnus : null, jamais une invention', () => {
  for (const x of ['sur rendez-vous', 'Mo-Fr', 'sunrise-sunset', '', null, 'Mo[1] 10:00-12:00', '19:00+']) { const r = openAt(x, '2026-12-28', 600); if (x === 'Mo-Fr') assert.equal(r.open, true); else assert.equal(r, null, String(x)); }
});
test('temps', () => {
  assert.equal(fmtT(1455), '0h15'); assert.equal(parseT('19h30'), 1170); assert.equal(parseT('25h'), null);
  assert.equal(parisToDate('2026-12-28', 1050).toISOString(), '2026-12-28T16:30:00.000Z');
  assert.equal(parisToDate('2026-07-14', 1450).toISOString(), '2026-07-14T22:10:00.000Z');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01'); assert.equal(relDate('2026-12-29', '2026-12-28'), 'Demain'); assert.equal(euro(4.5), '4,50 €');
});
test('html échappe les données externes', () => { assert.equal(String(html`<b>${'<img onerror=x>'}</b>${[html`<i>${1}</i>`]}`), '<b>&lt;img onerror=x&gt;</b><i>1</i>'); assert.equal(safeUrl('javascript:alert(1)'), ''); });
test('polyligne', () => assert.deepEqual(decodePoly('_p~iF~ps|U_ulLnnqC_mqNvxq`@')[2], [43.252, -126.453]));

const A = [48.853, 2.369], B = [48.856, 2.365], C = [48.86, 2.36], H = [48.853, 2.7826];
test('déroulé : heure imposée, attente, retard', () => {
  const o = { mode: 'car', days: [{ date: '2026-12-28', steps: [st('a', A, { t: 600 }), st('b', B, { t: 700 }), st('c', C, { t: 705 })] }] }, s = schedule(o, 0, prof);
  assert.equal(s.items[1].at, 700); assert.ok(s.items[1].wait > 50); assert.ok(s.items[2].late > 20); assert.ok(s.items[2].at > 705);
});
test('trajets : voiture vers le parking, à pied ensuite, métro si loin', () => {
  const o = { mode: 'car' }, d = { kind: 'depart', ll: H }, p = { kind: 'parking', ll: A };
  assert.equal(legMode(d, p, o, prof), 'car'); assert.equal(legMode(p, st('b', B), o, prof), 'walk'); assert.equal(legMode(p, st('x', [48.887, 2.30]), o, prof), 'transit');
});
test('parking : paliers, interpolation, 24 h', () => {
  const g = [[15, 1.25], [60, 5], [120, 10], [240, 20], [480, 40], [720, 45], [1440, 45]];
  assert.equal(parkCost(g, 10), 1.25); assert.equal(parkCost(g, 61), 6.25); assert.equal(parkCost(g, 600), 42.5); assert.equal(parkCost(g, 1500), 50); assert.equal(parkCost([], 60), null);
});
test('optimisation : raccourcit, respecte départ, parking et retour', () => {
  const steps = [{ id: 'd', kind: 'depart', ll: H, t: 600 }, { id: 'p', kind: 'parking', ll: A, dur: 5 }, st('loin', [48.872, 2.34]), st('pres', B), st('mid', C), { id: 'r', kind: 'retour', ll: A, dur: 5 }];
  const r = optimize({ mode: 'car', home: H, days: [{ date: '2026-12-28', steps }] }, 0, prof);
  assert.equal(r.steps[0].id, 'd'); assert.equal(r.steps[1].id, 'p'); assert.equal(r.steps.at(-1).id, 'r'); assert.equal(r.steps.length, 6);
  const closed = optimize({ mode: 'car', days: [{ date: '2026-12-28', steps: [st('x', A, { t: 1080 }), st('musee', B, { o: 'Mo-Su 10:00-18:00' }), st('soir', B, { o: 'Mo-Su 18:00-23:00' })].map((s, i) => i ? s : { ...s, t: null }), start: 1020 }] }, 0, prof);
  const ids = closed.steps.map(s => s.id); assert.ok(ids.indexOf('musee') < ids.indexOf('soir'));
});
test('budget : connu et estimé séparés', () => {
  const o = { people: 2, mode: 'car', days: [{ date: '2026-12-28', steps: [st('p', A, { kind: 'parking', pid: 'P', t: 1080, dur: 5 }), st('r', B, { cat: 'resto' }), st('m', C, { cost: 39 }), st('f', A, { kind: 'retour', t: 1380, dur: 5 })] }] };
  const b = budget(o, prof, [{ id: 'P', g: [[60, 5], [120, 10], [240, 20], [360, 30]] }]);
  assert.equal(b.known, 78); assert.ok(b.est > 95 && b.est < 101, String(b.est)); assert.ok(parkedFor(schedule(o, 0, prof)) >= 300);
});
test('copie et statuts', () => {
  const o = { id: 'x', title: 'T', days: [{ date: '2026-12-22', steps: [st('a', A, { done: true })] }], todo: [{ id: 1, d: true }] }, c = duplicate(o);
  assert.equal(c.days[0].steps[0].done, undefined); assert.equal(o.days[0].steps[0].done, true); assert.notEqual(c.id, 'x');
  assert.equal(status(o, { date: '2026-12-28', min: 0 }), 'done'); assert.equal(status(o, { date: '2026-12-22', min: 0 }), 'live'); assert.equal(status(c, { date: '2026-12-28', min: 0 }), 'draft');
  assert.equal(status({ days: [{ date: '2026-12-28', steps: [st('a', A, { t: 1395, dur: 60 })] }] }, { date: '2026-12-29', min: 20 }), 'live');
});
test('heure de départ conseillée', () => { const o = { mode: 'car', days: [{ date: '2026-12-28', steps: [{ kind: 'depart', ll: H, t: 1020 }, st('p', A, { kind: 'parking', t: 1100 })] }] }, s = schedule(o, 0, prof); assert.ok(leaveBy(s) < 1100 && leaveBy(s) > 1000); });
