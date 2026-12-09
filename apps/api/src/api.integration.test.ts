// Test d'intégration : lance l'API contre une base Postgres + PostGIS locale déjà remplie.
// Ignoré si TEST_DATABASE_URL n'est pas défini.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import postgres from 'postgres';
import { creerApp, type Sql } from './index';

const url = process.env.TEST_DATABASE_URL;

test('GET /api/radar autour du 3 rue de la Gare à Épinal', { skip: !url }, async () => {
  const pg = postgres(url!, { max: 2 });
  const app = creerApp(() => pg as unknown as Sql);
  const env = { DATABASE_URL: url!, ORIGINES: 'http://localhost:5173' };
  try {
    const rep = await app.request('/api/radar?lat=48.1730&lon=6.4510&rayon=500&annees=5', {}, env);
    assert.equal(rep.status, 200);
    const r = await rep.json();
    assert.equal(r.commune.nom, 'Épinal');
    assert.ok(r.permis.length >= 1, 'au moins un permis dans 500 m');
    assert.ok(r.permis.every((p: { precision_geo: string }) => p.precision_geo !== 'commune'));
    assert.ok(r.ventes.length >= 1);
    assert.ok(r.risques.some((x: { libelle: string }) => x.libelle === 'Inondation'));

    const proche = await (await app.request('/api/radar?lat=48.1730&lon=6.4510&rayon=200&annees=5', {}, env)).json();
    assert.ok(proche.permis.length <= r.permis.length);

    assert.equal((await app.request('/api/radar?lat=48.17&lon=6.45&rayon=300', {}, env)).status, 400);
    const commune = await app.request('/api/communes/epinal-88160', {}, env);
    assert.equal(commune.status, 200);
    assert.equal((await app.request('/api/communes/inconnue-00000', {}, env)).status, 404);
  } finally {
    await pg.end();
  }
});
