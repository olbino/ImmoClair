import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireParamsRadar, mediane } from './params';

const q = (s: string) => new URLSearchParams(s);

test('paramètres valides', () => {
  assert.deepEqual(lireParamsRadar(q('lat=48.17&lon=6.45&rayon=200')), { lat: 48.17, lon: 6.45, rayon: 200, annees: 3 });
});

test('paramètres refusés', () => {
  assert.ok('erreur' in lireParamsRadar(q('lat=48.17')));
  assert.ok('erreur' in lireParamsRadar(q('lat=48.17&lon=6.45&rayon=300')));
  assert.ok('erreur' in lireParamsRadar(q('lat=10&lon=100')));
  assert.ok('erreur' in lireParamsRadar(q('lat=48.17&lon=6.45&annees=0')));
});

test('médiane', () => {
  assert.equal(mediane([]), null);
  assert.equal(mediane([3, 1, 2]), 2);
  assert.equal(mediane([1000, 2001]), 1501);
});
