import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { sql, fermer } from './db.js';

const dossier = fileURLToPath(new URL('../../db/migrations/', import.meta.url));

const db = sql();
for (const f of (await readdir(dossier)).filter((f) => f.endsWith('.sql')).sort()) {
  console.log(`→ ${f}`);
  await db.unsafe(await readFile(join(dossier, f), 'utf8'));
}
await fermer();
console.log('✔ Migrations appliquées');
