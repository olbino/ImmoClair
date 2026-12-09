import { Readable } from 'node:stream';
import { parse } from 'csv-parse';
import { config } from './config.js';
import { json, recuperer } from './http.js';
import { sql, journaliser } from './db.js';
import { dateIso, departementDe, nombre } from './texte.js';
import { geocoder, type AdresseAGeocoder } from './geocode.js';

/**
 * Base Sitadel du SDES (vérifiée sur les fichiers de décembre 2026) : 4 fichiers CSV UTF-8 séparés par « ; »,
 * servis par l'API DiDo qui sait filtrer par département (paramètre DEP_CODE=eq:88).
 * - logements et locaux : TYPE_DAU (PC, DP, rarement PA) + NUM_DAU + ETAT_DAU ;
 * - permis d'aménager : NUM_PA + ETAT_PA ; permis de démolir : NUM_PD + ETAT_PD.
 * Les alias restent comparés sans tenir compte de la casse ; si un champ obligatoire manque,
 * l'import s'arrête et affiche les en-têtes réels du fichier.
 */
export const ALIAS = {
  num_dau: ['NUM_DAU', 'NUM_PA', 'NUM_PD'],
  type_dau: ['TYPE_DAU'],
  etat: ['ETAT_DAU', 'ETAT_PA', 'ETAT_PD'],
  commune: ['COMM'],
  date_autorisation: ['DATE_REELLE_AUTORISATION'],
  date_depot: ['DR_DEPOT'],
  an_depot: ['AN_DEPOT'],
  adr_num: ['ADR_NUM_TER'],
  adr_voie: ['ADR_LIBVOIE_TER'],
  adr_lieudit: ['ADR_LIEUDIT_TER'],
  adr_cp: ['ADR_CODPOST_TER'],
  adr_localite: ['ADR_LOCALITE_TER'],
  sec_cadastre: ['SEC_CADASTRE1'],
  num_cadastre: ['NUM_CADASTRE1'],
  nature_declaree: ['NATURE_PROJET_DECLAREE'],
  nature_completee: ['NATURE_PROJET_COMPLETEE'],
  destination: ['DESTINATION_PRINCIPALE'],
  nb_logements: ['NB_LGT_TOT_CREES'],
  surf_hab: ['SURF_HAB_CREEE'],
  surf_loc: ['SURF_LOC_CREEE'],
  surf_bureaux: ['SURF_BUR_CREEE'],
} as const;

type Champ = keyof typeof ALIAS;
export type Colonnes = Partial<Record<Champ, string>> & { fichier: 'logements' | 'locaux' | 'amenager' | 'demolir' };
const OBLIGATOIRES: Champ[] = ['num_dau', 'commune'];

export function resoudreColonnes(entetes: string[]): Colonnes {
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
  const fichier = index.has('NUM_PA') ? 'amenager'
    : index.has('NUM_PD') ? 'demolir'
    : res.nb_logements ? 'logements'
    : 'locaux';
  return { ...res, fichier };
}

const ETATS: Record<string, string> = { '2': 'Autorisé', '4': 'Annulé', '5': 'Commencé', '6': 'Terminé' };
const NATURES_DECLAREES: Record<string, string> = { '1': 'Nouvelle construction', '2': 'Travaux sur construction existante' };
const NATURES_COMPLETEES: Record<string, string> = {
  '1': 'Nouvelle construction',
  '2': 'Transformation',
  '3': 'Transformation avec extension',
  '4': 'Transformation avec réduction de surface',
  '5': 'Extension',
};
// Les codes de DESTINATION_PRINCIPALE diffèrent selon le fichier (dictionnaires des variables du SDES).
const DESTINATIONS_LOGEMENTS: Record<string, string> = { '1': 'Logement', '2': 'Non résidentiel' };
const DESTINATIONS_LOCAUX: Record<string, string> = {
  '1': 'Habitation', '2': 'Hôtellerie', '3': 'Bureaux', '4': 'Commerce', '6': 'Industrie',
  '7': 'Agriculture', '8': 'Entrepôt', '9': 'Service public',
};

// Colonnes inutiles à conserver dans `donnees` (place limitée dans Neon).
const IGNOREES = /^(REG_|DEP_LIBELLE|SEC_CADASTRE([2-9]|\d\d)|NUM_CADASTRE([2-9]|\d\d))/;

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

export function projetDepuisLigne(l: Record<string, string>, col: Colonnes): Projet | null {
  const v = (c: Champ) => (col[c] ? l[col[c]!]?.trim() || null : null);
  const num = v('num_dau');
  const commune = v('commune')?.padStart(5, '0');
  if (!num || !commune) return null;

  const type = col.fichier === 'amenager' ? 'PA' : col.fichier === 'demolir' ? 'PD' : (v('type_dau') ?? 'PC').toUpperCase();
  const voie = [v('adr_num'), v('adr_voie')].filter(Boolean).join(' ');
  const adresse = [voie || v('adr_lieudit'), v('adr_cp'), v('adr_localite')].filter(Boolean).join(' ') || null;
  const parcelle = [v('sec_cadastre'), v('num_cadastre')].filter(Boolean).join(' ') || null;
  const etat = v('etat');
  const nature = v('nature_completee') ? NATURES_COMPLETEES[v('nature_completee')!] : undefined;
  const natureDecl = v('nature_declaree');
  const destination = v('destination');
  const destinations = col.fichier === 'logements' ? DESTINATIONS_LOGEMENTS : DESTINATIONS_LOCAUX;
  const anDepot = v('an_depot');
  const hab = nombre(v('surf_hab')) ?? 0;
  const loc = nombre(v('surf_loc')) ?? 0;

  const donnees: Record<string, string> = {};
  for (const [k, val] of Object.entries(l)) {
    if (val !== '' && val != null && !IGNOREES.test(k)) donnees[k] = val;
  }

  return {
    num_dau: num,
    type_dau: type,
    etat: etat ? ETATS[etat] ?? etat : null,
    date_depot: dateIso(v('date_depot')) ?? (anDepot && /^\d{4}$/.test(anDepot) ? `${anDepot}-01-01` : null),
    date_autorisation: dateIso(v('date_autorisation')),
    code_insee: commune,
    adresse,
    parcelle,
    nature_projet: nature ?? (natureDecl ? NATURES_DECLAREES[natureDecl] ?? null : col.fichier === 'demolir' ? 'Démolition' : null),
    destination: destination ? destinations[destination] ?? null : null,
    nb_logements: col.fichier === 'logements' ? nombre(v('nb_logements')) : null,
    surface_m2: hab + loc > 0 ? hab + loc : null,
    donnees,
  };
}

type Ressource = { title: string; format: string; type: string; url: string };

/** Trouve les liens CSV à jour des fichiers Sitadel sur data.gouv.fr. */
export async function trouverUrlsSitadel(): Promise<string[]> {
  if (config.sitadelUrls.length) return config.sitadelUrls;
  const jeu = await json<{ resources: Ressource[] }>(`${config.dataGouvApi}/datasets/${config.sitadelJeu}/`);
  const urls = (jeu?.resources ?? [])
    .filter((r) => r.type === 'main' && r.format?.toLowerCase() === 'csv' && /\/dido\/api\/v1\/datafiles\/[^/]+\/csv/.test(r.url))
    .map((r) => r.url);
  if (!urls.length) throw new Error(`Aucun fichier CSV Sitadel trouvé dans le jeu data.gouv.fr ${config.sitadelJeu}.`);
  return urls;
}

/** Ajoute à un lien DiDo le filtre serveur sur le département. */
export function urlDepartement(url: string, dep: string): string {
  const u = new URL(url);
  if (!u.pathname.includes('/dido/api/')) return url; // lien manuel d'un autre site : pas de filtre serveur
  u.searchParams.set('withColumnName', 'true');
  u.searchParams.set('withColumnDescription', 'false');
  u.searchParams.set('withColumnUnit', 'false');
  u.searchParams.set('DEP_CODE', `eq:${dep}`);
  return u.toString();
}

export async function importerSitadel() {
  await journaliser('sitadel', async (c) => {
    const db = sql();
    const communes = new Set(
      (await db<{ code_insee: string }[]>`SELECT code_insee FROM communes`).map((r) => r.code_insee),
    );
    const deps = new Set(config.departements);
    const urls = await trouverUrlsSitadel();
    console.log(`${urls.length} fichier(s) Sitadel`);

    for (const base of urls) {
      for (const dep of deps) {
        const url = urlDepartement(base, dep);
        console.log(`→ ${url}`);
        const rep = await recuperer(url);
        if (!rep.body || rep.status === 404) throw new Error(`Fichier Sitadel introuvable : ${url}`);
        let colonnes: Colonnes | null = null;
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

        const projets = new Map<string, Projet>();
        for await (const ligne of csv as AsyncIterable<Record<string, string>>) {
          c.lues++;
          const p = projetDepuisLigne(ligne, colonnes!);
          if (!p || departementDe(p.code_insee) !== dep || !communes.has(p.code_insee)) continue;
          projets.set(`${p.type_dau}|${p.num_dau}`, p); // dernière ligne gardée en cas de doublon
        }
        const liste = [...projets.values()];
        console.log(`  ${liste.length} autorisations (${colonnes ? (colonnes as Colonnes).fichier : '?'}) — géocodage…`);

        const positions = await geocoder(liste.map((p, i): AdresseAGeocoder => ({
          id: String(i), adresse: p.adresse, code_insee: p.code_insee,
        })));
        console.log(`  ${positions.size}/${liste.length} placées à l'adresse ou à la rue`);

        for (let i = 0; i < liste.length; i += 500) {
          const lot = liste.slice(i, i + 500).map((p, j) => {
            const pos = positions.get(String(i + j));
            return {
              ...p,
              donnees: db.json(p.donnees as never),
              geom: pos ? `SRID=4326;POINT(${pos.lon} ${pos.lat})` : null,
              precision_geo: pos?.precision ?? 'commune',
            };
          });
          // Un même permis peut figurer dans le fichier logements et dans le fichier locaux : on fusionne.
          await db`
            INSERT INTO projets_urbanisme ${db(lot, 'num_dau', 'type_dau', 'etat', 'date_depot', 'date_autorisation',
              'code_insee', 'adresse', 'parcelle', 'nature_projet', 'destination', 'nb_logements', 'surface_m2',
              'donnees', 'geom', 'precision_geo')}
            ON CONFLICT (type_dau, num_dau) DO UPDATE SET
              etat = EXCLUDED.etat,
              date_autorisation = EXCLUDED.date_autorisation,
              date_depot = COALESCE(EXCLUDED.date_depot, projets_urbanisme.date_depot),
              nature_projet = COALESCE(EXCLUDED.nature_projet, projets_urbanisme.nature_projet),
              destination = COALESCE(projets_urbanisme.destination, EXCLUDED.destination),
              nb_logements = GREATEST(EXCLUDED.nb_logements, projets_urbanisme.nb_logements),
              surface_m2 = GREATEST(EXCLUDED.surface_m2, projets_urbanisme.surface_m2),
              donnees = projets_urbanisme.donnees || EXCLUDED.donnees,
              geom = COALESCE(EXCLUDED.geom, projets_urbanisme.geom),
              precision_geo = CASE WHEN EXCLUDED.geom IS NULL THEN projets_urbanisme.precision_geo
                                   ELSE EXCLUDED.precision_geo END,
              maj = now()`;
          c.ecrites += lot.length;
        }
      }
    }

    // Permis non localisables : rattachés au centre de leur commune.
    await db`
      UPDATE projets_urbanisme p SET geom = c.centre, precision_geo = 'commune'
      FROM communes c WHERE p.code_insee = c.code_insee AND p.geom IS NULL`;
  });
}
