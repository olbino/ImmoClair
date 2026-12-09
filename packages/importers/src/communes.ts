import { config } from './config.js';
import { json } from './http.js';
import { sql, journaliser } from './db.js';
import { slugCommune } from './texte.js';

type CommuneGeo = {
  nom: string;
  code: string;
  codesPostaux?: string[];
  population?: number;
  centre?: { type: 'Point'; coordinates: [number, number] };
};

export async function importerCommunes() {
  await journaliser('communes', async (c) => {
    const db = sql();
    for (const dep of config.departements) {
      const url = `${config.geoApiUrl}/departements/${dep}/communes?fields=nom,code,codesPostaux,centre,population&format=json`;
      const communes = (await json<CommuneGeo[]>(url)) ?? [];
      c.lues += communes.length;
      for (const co of communes) {
        const [lon, lat] = co.centre?.coordinates ?? [null, null];
        await db`
          INSERT INTO communes (code_insee, nom, slug, departement, codes_postaux, population, centre, maj)
          VALUES (${co.code}, ${co.nom}, ${slugCommune(co.nom, co.code)}, ${dep}, ${co.codesPostaux ?? []},
                  ${co.population ?? null},
                  CASE WHEN ${lon}::float8 IS NULL THEN NULL
                       ELSE ST_SetSRID(ST_MakePoint(${lon}::float8, ${lat}::float8), 4326)::geography END,
                  now())
          ON CONFLICT (code_insee) DO UPDATE SET
            nom = EXCLUDED.nom, slug = EXCLUDED.slug, codes_postaux = EXCLUDED.codes_postaux,
            population = EXCLUDED.population, centre = EXCLUDED.centre, maj = now()`;
        c.ecrites++;
      }
    }
  });
}
