import { config } from './config.js';
import { json, parallele } from './http.js';
import { sql, journaliser } from './db.js';

type Risque = { code_insee: string; type: string; libelle: string; niveau: string | null; details: unknown };

// Les réponses de l'API Géorisques v1 sont lues de façon tolérante :
// les noms de champs sont à revérifier sur https://www.georisques.gouv.fr/doc-api.
type Reponse<T> = { data?: T[]; results?: number };

export async function risquesCommune(code: string): Promise<Risque[]> {
  const base = config.georisquesUrl;
  const sortie: Risque[] = [];

  const gaspar = await json<Reponse<{ risques_detail?: { num_risque?: string; libelle_risque_long?: string }[] }>>(
    `${base}/gaspar/risques?code_insee=${code}`,
  );
  for (const r of gaspar?.data?.[0]?.risques_detail ?? []) {
    if (r.libelle_risque_long) {
      sortie.push({ code_insee: code, type: 'gaspar', libelle: r.libelle_risque_long, niveau: null, details: r });
    }
  }

  const radon = await json<Reponse<{ classe_potentiel?: string }>>(`${base}/radon?code_insee=${code}`);
  const classe = radon?.data?.[0]?.classe_potentiel;
  if (classe) {
    const niveaux: Record<string, string> = { '1': 'Faible', '2': 'Faible avec facteurs aggravants', '3': 'Significatif' };
    sortie.push({ code_insee: code, type: 'radon', libelle: 'Potentiel radon', niveau: niveaux[classe] ?? classe, details: radon?.data?.[0] });
  }

  const seisme = await json<Reponse<{ code_zone?: string; zone_sismicite?: string }>>(
    `${base}/zonage_sismique?code_insee=${code}`,
  );
  const zone = seisme?.data?.[0];
  if (zone?.code_zone) {
    sortie.push({ code_insee: code, type: 'sismicite', libelle: 'Zone de sismicité', niveau: zone.zone_sismicite ?? `Zone ${zone.code_zone}`, details: zone });
  }

  const catnat = await json<Reponse<unknown>>(`${base}/gaspar/catnat?code_insee=${code}&page_size=1`);
  if (catnat?.results != null) {
    sortie.push({ code_insee: code, type: 'catnat', libelle: 'Arrêtés de catastrophe naturelle', niveau: String(catnat.results), details: {} });
  }

  return sortie;
}

export async function importerGeorisques() {
  await journaliser('georisques', async (c) => {
    const db = sql();
    const communes = await db<{ code_insee: string }[]>`
      SELECT code_insee FROM communes WHERE departement = ANY(${config.departements})`;
    await parallele(communes, 4, async ({ code_insee }) => {
      const risques = await risquesCommune(code_insee);
      c.lues += risques.length;
      await db.begin(async (tx) => {
        await tx`DELETE FROM risques WHERE code_insee = ${code_insee}`;
        for (const r of risques) {
          await tx`INSERT INTO risques (code_insee, type, libelle, niveau, details)
                   VALUES (${r.code_insee}, ${r.type}, ${r.libelle}, ${r.niveau}, ${tx.json(r.details as never)})
                   ON CONFLICT DO NOTHING`;
          c.ecrites++;
        }
      });
    });
  });
}
