import { Readable } from 'node:stream';
import { parse } from 'csv-parse';
import { config } from './config.js';
import { recuperer } from './http.js';
import { sql, journaliser } from './db.js';
import { dateIso, departementDe, nombre } from './texte.js';
import { geocoder, type AdresseAGeocoder } from './geocode.js';

/**
 * Les noms de colonnes Sitadel changent selon les millésimes et les fichiers
 * (logements, locaux, aménager, démolir). Chaque champ accepte plusieurs alias,
 * comparés sans tenir compte de la casse. Si un champ obligatoire est introuvable,
 * l'import s'arrête et affiche les en-têtes réels du fichier pour corriger la liste.
 */
export const ALIAS = {
  num_dau: ['NUM_DAU', 'NUM_PA', 'NUM_PD', 'NUM_PC'],
  type_dau: ['TYPE_DAU'],
  etat: ['ETAT_DAU', 'ETAT_PC', 'ETAT_PA', 'ETAT_PD'],
  commune: ['COMM', 'CODE_COMMUNE', 'COMM_CODE', 'CODGEO'],
  departement: ['DEP_CODE', 'DEP', 'CODE_DEP'],
  date_autorisation: ['DATE_REELLE_AUTORISATION', 'DATE_AUTORISATION', 'DAU_DATE'],
  date_depot: ['DATE_REELLE_DEPOT', 'DATE_DEPOT', 'DPC_PREM'],
  an_depot: ['AN_DEPOT'],
  adr_num: ['ADR_NUM_TER'],
  adr_type_voie: ['ADR_TYPEVOIE_TER'],
  adr_voie: ['ADR_LIBVOIE_TER'],
  adr_lieudit: ['ADR_LIEUDIT_TER'],
  adr_cp: ['ADR_CODPOST_TER'],
  adr_localite: ['ADR_LOCALITE_TER'],
  sec_cadastre: ['SEC_CADASTRE1'],
  num_cadastre: ['NUM_CADASTRE1'],
  nature_projet: ['NATURE_PROJET_COMPLETEE', 'NATURE_PROJET_DECLAREE', 'NATURE_PROJET'],
  destination: ['DESTINATION_PRINCIPALE', 'DESTINATION'],
  nb_logements: ['NB_LGT_TOT_CREES', 'NB_LGT_TOT'],
  surface: ['SURF_HAB_CREEE', 'SURF_LOC_CREEE', 'SURF_TOT_M2', 'SURF_CREEE'],
} as const;

type Champ = keyof typeof ALIAS;
const OBLIGATOIRES: Champ[] = ['num_dau', 'commune'];

export function resoudreColonnes(entetes: string[]): Partial<Record<Champ, string>> {
  const index = new Map(entetes.map((e) => [e.trim().toUpperCase(), e]));
  const res: Partial<Record<Champ, string>> = {};
  for (const champ of Object.keys(ALIAS) as Champ[]) {
    for (const a of ALIAS[champ]) {
      const trouve = index.get(a);
      if (trouve) { res[champ] = trouve; break; }
    }
  }
  const manquants = OBLIGATOIRES.filter((c) => !res[c]);
  if (manquants.length) {
    throw new Error(
      `Colonnes Sitadel introuvables : ${manquants.join(', ')}. En-têtes du fichier : ${entetes.join(';')}`,
    );
  }
  return res;
}

const ETATS: Record<string, string> = {
  '2': 'Autorisé', '4': 'Annulé', '5': 'Commencé', '6': 'Terminé',
};
const NATURES: Record<string, string> = {
  '1': 'Nouvelle construction', '2': 'Travaux sur construction existante',
};
const DESTINATIONS: Record<string, string> = {
  '1': 'Logement', '2': 'Hébergement hôtelier', '3': 'Bureaux', '4': 'Commerce', '5': 'Artisanat',
  '6': 'Industrie', '7': 'Exploitation agricole ou forestière', '8': 'Entrepôt', '9': 'Service public',
};

export type Projet = {
  num_dau: string;
  type_dau: string;
  etat: string | null;
  date_depot: string | null;
  date_autorisation: string | null;
  code_insee: string;
  adresse: string | null;
  parcelle: string | null;
  nature_projet: string | null;
  destination: string | null;
  nb_logements: number | null;
  surface_m2: number | null;
  donnees: Record<string, string>;
};

export function projetDepuisLigne(l: Record<string, string>, col: Partial<Record<Champ, string>>): Projet | null {
  const v = (c: Champ) => (col[c] ? l[col[c]!]?.trim() || null : null);
  const num = v('num_dau');
  const commune = v('commune')?.padStart(5, '0');
  if (!num || !commune) return null;

  const type = v('type_dau') ?? num.match(/^(PC|PA|PD|DP)/i)?.[1]?.toUpperCase() ?? 'PC';
  const voie = [v('adr_num'), v('adr_type_voie'), v('adr_voie')].filter(Boolean).join(' ');
  const adresse = [voie || v('adr_lieudit'), v('adr_cp'), v('adr_localite')].filter(Boolean).join(' ') || null;
  const parcelle = [v('sec_cadastre'), v('num_cadastre')].filter(Boolean).join(' ') || null;
  const etat = v('etat');
  const nature = v('nature_projet');
  const destination = v('destination');
  const anDepot = v('an_depot');

  return {
    num_dau: num,
    type_dau: type,
    etat: etat ? ETATS[etat] ?? etat : null,
    date_depot: dateIso(v('date_depot')) ?? (anDepot && /^\d{4}$/.test(anDepot) ? `${anDepot}-01-01` : null),
    date_autorisation: dateIso(v('date_autorisation')),
    code_insee: commune,
    adresse,
    parcelle,
    nature_projet: nature ? NATURES[nature] ?? nature : null,
    destination: destination ? DESTINATIONS[destination] ?? destination : null,
    nb_logements: nombre(v('nb_logements')),
    surface_m2: nombre(v('surface')),
    donnees: l,
  };
}

export async function importerSitadel() {
  if (!config.sitadelUrls.length) {
    throw new Error('SITADEL_URLS est vide : collez les liens des fichiers CSV depuis data.gouv.fr dans .env.');
  }
  await journaliser('sitadel', async (c) => {
    const db = sql();
    const communes = new Set(
      (await db<{ code_insee: string }[]>`SELECT code_insee FROM communes`).map((r) => r.code_insee),
    );
    const deps = new Set(config.departements);

    for (const url of config.sitadelUrls) {
      console.log(`→ ${url}`);
      const rep = await recuperer(url);
      if (!rep.body || rep.status === 404) throw new Error(`Fichier Sitadel introuvable : ${url}`);
      let colonnes: Partial<Record<Champ, string>> | null = null;
      const csv = Readable.fromWeb(rep.body as never).pipe(
        parse({
          delimiter: ';',
          bom: true,
          encoding: config.sitadelEncodage === 'latin1' ? 'latin1' : 'utf8',
          relax_column_count: true,
          relax_quotes: true,
          columns: (entetes: string[]) => {
            colonnes = resoudreColonnes(entetes);
            return entetes;
          },
        }),
      );

      const projets: Projet[] = [];
      for await (const ligne of csv as AsyncIterable<Record<string, string>>) {
        c.lues++;
        const p = projetDepuisLigne(ligne, colonnes!);
        if (!p || !deps.has(departementDe(p.code_insee)) || !communes.has(p.code_insee)) continue;
        projets.push(p);
      }
      console.log(`  ${projets.length} autorisations dans ${[...deps].join(', ')} — géocodage…`);

      const aGeocoder: AdresseAGeocoder[] = projets.map((p, i) => ({
        id: String(i), adresse: p.adresse, code_insee: p.code_insee,
      }));
      const positions = await geocoder(aGeocoder);

      for (let i = 0; i < projets.length; i += 500) {
        const lot = projets.slice(i, i + 500).map((p, j) => {
          const pos = positions.get(String(i + j));
          return {
            ...p,
            donnees: db.json(p.donnees as never),
            geom: pos ? `SRID=4326;POINT(${pos.lon} ${pos.lat})` : null,
            precision_geo: pos?.precision ?? 'commune',
          };
        });
        await db`
          INSERT INTO projets_urbanisme ${db(lot, 'num_dau', 'type_dau', 'etat', 'date_depot', 'date_autorisation',
            'code_insee', 'adresse', 'parcelle', 'nature_projet', 'destination', 'nb_logements', 'surface_m2',
            'donnees', 'geom', 'precision_geo')}
          ON CONFLICT (num_dau) DO UPDATE SET
            etat = EXCLUDED.etat, date_autorisation = EXCLUDED.date_autorisation,
            nb_logements = EXCLUDED.nb_logements, surface_m2 = EXCLUDED.surface_m2, donnees = EXCLUDED.donnees,
            geom = COALESCE(EXCLUDED.geom, projets_urbanisme.geom),
            precision_geo = CASE WHEN EXCLUDED.geom IS NULL THEN projets_urbanisme.precision_geo
                                 ELSE EXCLUDED.precision_geo END,
            maj = now()`;
        c.ecrites += lot.length;
      }

      // Permis non localisables : rattachés au centre de leur commune.
      await db`
        UPDATE projets_urbanisme p SET geom = c.centre, precision_geo = 'commune'
        FROM communes c WHERE p.code_insee = c.code_insee AND p.geom IS NULL`;
    }
  });
}
