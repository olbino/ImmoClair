// Copie le build du radar (apps/web/dist) dans apps/seo/dist/radar pour un déploiement unique sur Cloudflare Pages.
import { cp, rm } from 'node:fs/promises';

const cible = new URL('../apps/seo/dist/radar/', import.meta.url);
await rm(cible, { recursive: true, force: true });
await cp(new URL('../apps/web/dist/', import.meta.url), cible, { recursive: true });
console.log('✔ Site assemblé dans apps/seo/dist (radar sous /radar/)');
