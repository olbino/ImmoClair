import { createGunzip } from 'node:zlib';
import { Readable } from 'node:stream';
import { parse } from 'csv-parse';
import { config } from './config.js';
import { recuperer } from './http.js';
import { sql, journaliser } from './db.js';
import { dateIso, nombre } from './texte.js';

export type LigneDvf = Record<string, string>;

export type Vente = {
  id_mutation: string;
  date_mutation: string;
  code_insee: string;
  type_local: 'Maison' | 'Appartement';
  valeur_fonciere: number;
  surface_bati: number;
  nb_pieces: number | null;
  adresse: string | null;
  lon: number | null;
  lat: number | null;
};

/**
 * Regroupe les lignes d'une mutation DVF et ne garde que les ventes simples :
 * exactement un logement (maison ou appartement), pas d'autre local que des dépendances.
 * Sans ce filtre, le prix au m² des ventes groupées (immeubles, lots multiples) serait faux.
 */
export function venteDepuisMutation(lignes: LigneDvf[]): Vente | null {
  const premiere = lignes[0];
  if (!premiere || premiere.nature_mutation !== 'Vente') return null;
  const valeur = nombre(premiere.valeur_fonciere);
  const date = dateIso(premiere.date_mutation);
  if (!valeur || !date) return null;

  const logements = new Map<string, LigneDvf>();
  for (const l of lignes) {
    const t = l.type_local;
    if (!t || t === 'Dépendance') continue;
    if (t !== 'Maison' && t !== 'Appartement') return null; // local commercial ou industriel
    logements.set(`${l.id_parcelle}|${l.lot1_numero ?? ''}|${t}|${l.surface_reelle_bati}`, l);
  }
  if (logements.size !== 1) return null;
  const [log] = logements.values();
  const surface = nombre(log.surface_reelle_bati);
  if (!surface || surface < 9) return null;

  const adresse = [log.adresse_numero, log.adresse_suffixe, log.adresse_nom_voie, log.code_postal, log.nom_commune]
    .filter(Boolean)
    .join(' ') || null;

  return {
    id_mutation: premiere.id_mutation,
    date_mutation: date,
    code_insee: premiere.code_commune,
    type_local: log.type_local as Vente['type_local'],
    valeur_fonciere: valeur,
    surface_bati: surface,
    nb_pieces: nombre(log.nombre_pieces_principales),
    adresse,
    lon: nombre(log.longitude),
    lat: nombre(log.latitude),
  };
}

async function* mutations(flux: AsyncIterable<LigneDvf>) {
  let courant: LigneDvf[] = [];
  for await (const l of flux) {
    if (courant.length && courant[0].id_mutation !== l.id_mutation) {
      yield courant;
      courant = [];
    }
    courant.push(l);
  }
  if (courant.length) yield courant;
}

export async function importerDvf() {
  await journaliser('dvf', async (c) => {
    const db = sql();
    const communesConnues = new Set(
      (await db<{ code_insee: string }[]>`SELECT code_insee FROM communes`).map((r) => r.code_insee),
    );
    for (const annee of config.dvfAnnees) {
      for (const dep of config.departements) {
        const url = `${config.dvfUrl}/${annee}/departements/${dep}.csv.gz`;
        const rep = await recuperer(url);
        if (rep.status === 404 || !rep.body) {
          console.warn(`DVF ${annee}/${dep} introuvable, ignoré`);
          continue;
        }
        const csv = Readable.fromWeb(rep.body as never)
          .pipe(createGunzip())
          .pipe(parse({ columns: true, relax_column_count: true }));
        let lot: Vente[] = [];
        const ecrire = async () => {
          if (!lot.length) return;
          const lignes = lot.map((v) => ({
            ...v,
            geom: v.lon != null && v.lat != null ? `SRID=4326;POINT(${v.lon} ${v.lat})` : null,
          }));
          await db`
            INSERT INTO ventes ${db(lignes, 'id_mutation', 'date_mutation', 'code_insee', 'type_local',
              'valeur_fonciere', 'surface_bati', 'nb_pieces', 'adresse', 'geom')}
            ON CONFLICT (id_mutation) DO UPDATE SET
              valeur_fonciere = EXCLUDED.valeur_fonciere, surface_bati = EXCLUDED.surface_bati,
              geom = EXCLUDED.geom`;
          c.ecrites += lot.length;
          lot = [];
        };
        for await (const m of mutations(csv)) {
          c.lues++;
          const v = venteDepuisMutation(m);
          if (v && communesConnues.has(v.code_insee)) lot.push(v);
          if (lot.length >= 500) await ecrire();
        }
        await ecrire();
      }
    }
  });
}
