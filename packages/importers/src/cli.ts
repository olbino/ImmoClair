import { fermer } from './db.js';
import { importerCommunes } from './communes.js';
import { importerGeorisques } from './georisques.js';
import { importerDvf } from './dvf.js';
import { importerSitadel } from './sitadel.js';
import { config } from './config.js';

const etapes = {
  communes: importerCommunes,
  georisques: importerGeorisques,
  dvf: importerDvf,
  sitadel: importerSitadel,
} as const;

const demande = process.argv[2] ?? 'tout';
const aLancer =
  demande === 'tout'
    ? (Object.keys(etapes) as (keyof typeof etapes)[])
    : demande in etapes
      ? [demande as keyof typeof etapes]
      : null;

if (!aLancer) {
  console.error(`Import inconnu « ${demande} ». Choix : ${Object.keys(etapes).join(', ')}, tout`);
  process.exit(1);
}

let code = 0;
try {
  for (const e of aLancer) {
    if (e === 'sitadel' && demande === 'tout' && !config.sitadelUrls.length) {
      console.warn('\n=== Import sitadel ignoré : SITADEL_URLS est vide ===');
      continue;
    }
    console.log(`\n=== Import ${e} ===`);
    await etapes[e]();
  }
} catch (e) {
  console.error('✘', e instanceof Error ? e.message : e);
  code = 1;
} finally {
  await fermer();
}
process.exit(code);
