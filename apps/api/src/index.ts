import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { neon } from '@neondatabase/serverless';
import { lireParamsRadar, mediane } from './params';

type Env = { DATABASE_URL: string; ORIGINES?: string };

/** Requête SQL en gabarit (tagged template) qui renvoie des lignes. Neon en production, Postgres local en test. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Sql = (textes: TemplateStringsArray, ...valeurs: unknown[]) => Promise<Record<string, any>[]>;

export function creerApp(fabriqueSql: (env: Env) => Sql) {
  const app = new Hono<{ Bindings: Env }>();

  // CORS seulement si l'API est servie depuis un autre domaine que le site (Worker séparé).
  // Servie par les Pages Functions du site, elle est sur la même origine et ORIGINES est absent.
  app.use('/api/*', (c, next) =>
    c.env.ORIGINES
      ? cors({ origin: c.env.ORIGINES.split(',').map((o) => o.trim()), allowMethods: ['GET'] })(c, next)
      : next(),
  );

  app.get('/api/sante', (c) => c.json({ ok: true }));

  /** Tout ce qui entoure un point : permis, ventes, risques de la commune. */
  app.get('/api/radar', async (c) => {
    const p = lireParamsRadar(new URL(c.req.url).searchParams);
    if ('erreur' in p) return c.json(p, 400);
    const sql = fabriqueSql(c.env);
    const point = `SRID=4326;POINT(${p.lon} ${p.lat})`;

    const [communes, permis, ventes] = await Promise.all([
      sql`SELECT code_insee, nom, slug FROM communes
          WHERE centre IS NOT NULL
          ORDER BY centre <-> ${point}::geography LIMIT 1`,
      sql`SELECT id, num_dau, type_dau, etat, date_depot, date_autorisation, adresse, nature_projet, destination,
                 nb_logements, surface_m2, precision_geo,
                 ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lon,
                 round(ST_Distance(geom, ${point}::geography)) AS distance_m
          FROM projets_urbanisme
          WHERE ST_DWithin(geom, ${point}::geography, ${p.rayon})
            AND precision_geo <> 'commune'
            AND coalesce(date_autorisation, date_depot) >= current_date - make_interval(years => ${p.annees})
          ORDER BY coalesce(date_autorisation, date_depot) DESC NULLS LAST
          LIMIT 300`,
      sql`SELECT id_mutation, date_mutation, type_local, valeur_fonciere, surface_bati, nb_pieces, prix_m2, adresse,
                 ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lon,
                 round(ST_Distance(geom, ${point}::geography)) AS distance_m
          FROM ventes
          WHERE ST_DWithin(geom, ${point}::geography, ${p.rayon})
            AND date_mutation >= current_date - interval '3 years'
          ORDER BY date_mutation DESC
          LIMIT 300`,
    ]);

    const commune = communes[0] ?? null;
    const [risques, permisCommune] = commune
      ? await Promise.all([
          sql`SELECT type, libelle, niveau FROM risques WHERE code_insee = ${commune.code_insee} ORDER BY type, libelle`,
          // Permis sans position précise : listés au niveau de la commune, sans distance.
          sql`SELECT count(*)::int AS n FROM projets_urbanisme
              WHERE code_insee = ${commune.code_insee} AND precision_geo = 'commune'
                AND coalesce(date_autorisation, date_depot) >= current_date - make_interval(years => ${p.annees})`,
        ])
      : [[], [{ n: 0 }]];

    const prix = (type: string) =>
      mediane(ventes.filter((v) => v.type_local === type).map((v) => Number(v.prix_m2)).filter(Number.isFinite));

    c.header('Cache-Control', 'public, max-age=3600');
    return c.json({
      centre: { lat: p.lat, lon: p.lon },
      rayon: p.rayon,
      annees: p.annees,
      commune,
      permis,
      permis_non_localises: permisCommune[0]?.n ?? 0,
      ventes,
      prix_m2_median: { maison: prix('Maison'), appartement: prix('Appartement') },
      risques,
    });
  });

  /** Données d'une commune (utilisé par les pages SEO et le site). */
  app.get('/api/communes/:slug', async (c) => {
    const sql = fabriqueSql(c.env);
    const [commune] = await sql`SELECT * FROM communes_stats WHERE slug = ${c.req.param('slug')}`;
    if (!commune) return c.json({ erreur: 'Commune inconnue.' }, 404);
    const risques = await sql`SELECT type, libelle, niveau FROM risques WHERE code_insee = ${commune.code_insee}`;
    c.header('Cache-Control', 'public, max-age=86400');
    return c.json({ ...commune, risques });
  });

  app.onError((err, c) => {
    console.error(err);
    return c.json({ erreur: 'Erreur interne.' }, 500);
  });

  return app;
}

export default creerApp((env) => neon(env.DATABASE_URL) as unknown as Sql);
