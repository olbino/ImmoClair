import { neon } from '@neondatabase/serverless';
import postgres from 'postgres';

const url = import.meta.env.DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) {
  throw new Error('DATABASE_URL manquante : les pages communes sont générées à partir de la base Neon au moment du build.');
}

// Neon (HTTP) en production ; postgres.js pour une base locale de test (le driver Neon ne parle pas à un Postgres classique).
type Sql = (t: TemplateStringsArray, ...v: unknown[]) => Promise<Record<string, unknown>[]>;
const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
export const sql: Sql = local ? (postgres(url, { max: 2 }) as unknown as Sql) : (neon(url) as unknown as Sql);
export const DEPARTEMENTS = (process.env.DEPARTEMENTS ?? '88').split(',').map((d) => d.trim());

export const NOMS_DEPARTEMENTS: Record<string, string> = {
  '08': 'Ardennes', '10': 'Aube', '51': 'Marne', '52': 'Haute-Marne', '54': 'Meurthe-et-Moselle',
  '55': 'Meuse', '57': 'Moselle', '67': 'Bas-Rhin', '68': 'Haut-Rhin', '88': 'Vosges',
};

export type Commune = {
  code_insee: string;
  nom: string;
  slug: string;
  departement: string;
  population: number | null;
  lat: number | null;
  lon: number | null;
  permis_12_mois: number;
  prix_m2_maison: number | null;
  prix_m2_appartement: number | null;
};

export type Projet = {
  type_dau: string;
  etat: string | null;
  date_autorisation: string | null;
  adresse: string | null;
  nature_projet: string | null;
  destination: string | null;
  nb_logements: number | null;
  surface_m2: string | null;
  lat: number | null;
  lon: number | null;
  precision_geo: string;
};

export type Risque = { type: string; libelle: string; niveau: string | null };

export async function communes(): Promise<Commune[]> {
  return (await sql`SELECT * FROM communes_stats WHERE departement = ANY(${DEPARTEMENTS}) ORDER BY nom`) as unknown as Commune[];
}

export async function detailCommune(code: string) {
  const [projets, risques, voisines] = await Promise.all([
    sql`SELECT type_dau, etat, date_autorisation, adresse, nature_projet, destination, nb_logements, surface_m2,
               ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lon, precision_geo
        FROM projets_urbanisme WHERE code_insee = ${code}
        ORDER BY date_autorisation DESC NULLS LAST LIMIT 20`,
    sql`SELECT type, libelle, niveau FROM risques WHERE code_insee = ${code} ORDER BY type, libelle`,
    sql`SELECT c2.nom, c2.slug FROM communes c1 JOIN communes c2 ON c2.code_insee <> c1.code_insee
        WHERE c1.code_insee = ${code} AND c2.centre IS NOT NULL
        ORDER BY c2.centre <-> c1.centre LIMIT 8`,
  ]);
  return {
    projets: projets as unknown as Projet[],
    risques: risques as unknown as Risque[],
    voisines: voisines as unknown as { nom: string; slug: string }[],
  };
}
