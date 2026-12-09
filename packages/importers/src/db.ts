import postgres from 'postgres';
import { config, exigerBase } from './config.js';

let client: postgres.Sql | null = null;

export function sql(): postgres.Sql {
  exigerBase();
  // SSL obligatoire avec Neon ; désactivé pour une base locale de test.
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(config.databaseUrl);
  client ??= postgres(config.databaseUrl, { ssl: local ? false : 'require', max: 4, onnotice: () => {} });
  return client;
}

export async function fermer() {
  await client?.end({ timeout: 5 });
  client = null;
}

/** Exécute un import en l'inscrivant dans imports_journal. */
export async function journaliser(
  source: string,
  travail: (compteurs: { lues: number; ecrites: number }) => Promise<void>,
) {
  const db = sql();
  const [{ id }] = await db<{ id: number }[]>`
    INSERT INTO imports_journal (source) VALUES (${source}) RETURNING id`;
  const compteurs = { lues: 0, ecrites: 0 };
  try {
    await travail(compteurs);
    await db`UPDATE imports_journal SET fin = now(), statut = 'ok',
      lignes_lues = ${compteurs.lues}, lignes_ecrites = ${compteurs.ecrites} WHERE id = ${id}`;
    console.log(`✔ ${source} : ${compteurs.lues} lues, ${compteurs.ecrites} écrites`);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await db`UPDATE imports_journal SET fin = now(), statut = 'erreur', message = ${message},
      lignes_lues = ${compteurs.lues}, lignes_ecrites = ${compteurs.ecrites} WHERE id = ${id}`;
    throw e;
  }
}
