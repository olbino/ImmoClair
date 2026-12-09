# ImmoClair

Radar de voisinage (gratuit) et analyseur de dossier immobilier (payant), sous une seule marque.
Ce dépôt contient la **phase 1 : le Radar de voisinage sur les Vosges (88)**.

## Contenu

| Dossier | Rôle | Technologie |
| --- | --- | --- |
| `apps/web` | Radar : recherche d'adresse, carte, liste des projets, risques, prix | React + Vite + TypeScript + Tailwind, Leaflet |
| `apps/api` | API `/api/radar` et `/api/communes/:slug` | Cloudflare Worker (Hono) + Neon |
| `apps/seo` | Pages statiques par commune, sitemap, accueil | Astro |
| `packages/importers` | Imports Sitadel, DVF, Géorisques, communes + géocodage | Node (scripts) |
| `packages/db/migrations` | Schéma Postgres + PostGIS | SQL |
| `.github/workflows` | Import mensuel automatique | GitHub Actions |

Le site publié est un seul projet Cloudflare Pages : les pages Astro à la racine, le radar sous `/radar/`.

## Installation (Windows, PowerShell)

Prérequis : Node.js 22, un compte Neon (base en région UE), un compte Cloudflare.

```powershell
git clone https://github.com/olbino/ImmoClair.git
cd ImmoClair
npm install
copy .env.example .env          # puis renseigner DATABASE_URL (chaîne Neon)
copy apps\api\.dev.vars.example apps\api\.dev.vars   # même DATABASE_URL
```

Créer le schéma, puis importer les données des Vosges :

```powershell
npm run db:migrate
npm run import:communes
npm run import:georisques
npm run import:dvf
npm run import:sitadel
```

Les scripts d'import lisent `.env` à la racine du dépôt.

## Développement

Dans deux terminaux :

```powershell
npm run dev:api    # Worker sur http://localhost:8787
npm run dev:web    # radar sur http://localhost:5173/radar/
```

Pages communes : `npm run dev:seo` (http://localhost:4321). Astro lit `apps/seo/.env` : copiez-y la ligne `DATABASE_URL`.

Tests et vérification des types : `npm test` et `npm run typecheck`.
Le test d'intégration de l'API tourne si `TEST_DATABASE_URL` pointe vers une base Postgres + PostGIS remplie.

## Sources de données

| Donnée | Source | Comment on la récupère |
| --- | --- | --- |
| Communes | geo.api.gouv.fr | API, par département |
| Risques par commune | API Géorisques v1 (GASPAR, radon, sismicité, CatNat) | API, commune par commune |
| Prix de vente | DVF géolocalisées (`files.data.gouv.fr/geo-dvf`) | CSV par année et département |
| Permis | Sitadel, liste des autorisations d'urbanisme (SDES) | CSV DiDo filtré par département côté serveur |
| Géocodage | Géoplateforme IGN (`data.geopf.fr/geocodage`) | Endpoint CSV par lots, filtré par code INSEE |

**Sitadel** : l'import trouve tout seul les liens à jour des 4 fichiers (logements, locaux, aménager, démolir)
dans le jeu de données du SDES sur data.gouv.fr, et demande à l'API DiDo du SDES de ne renvoyer que les départements
voulus (`DEP_CODE=eq:88`) : environ 5 Mo pour les Vosges au lieu de plusieurs centaines. Le format a été vérifié sur
les fichiers de décembre 2026 (UTF-8, séparateur `;`). Pour imposer d'autres liens, renseigner `SITADEL_URLS`.

Règles de qualité appliquées :

- DVF : seules les ventes d'un seul logement (maison ou appartement, dépendances admises) servent au prix au m²,
  pour ne pas fausser la médiane avec les ventes groupées.
- Sitadel : un permis est placé à l'adresse si le géocodeur répond avec un score ≥ 0,5 dans la bonne commune ;
  sinon il est rattaché au centre de la commune et n'apparaît pas sur la carte du radar (il est compté à part).

## Déploiement

1. **API** : `cd apps/api`, `npx wrangler secret put DATABASE_URL`, puis `npx wrangler deploy`.
   Mettre à jour `ORIGINES` dans `wrangler.toml` avec le domaine du site.
2. **Site** : projet Cloudflare Pages relié au dépôt, commande de build `npm run build:site`,
   dossier de sortie `apps/seo/dist`, variables `DATABASE_URL` et `VITE_API_URL` (URL du Worker).
3. **Import mensuel** : dans GitHub, ajouter le secret `DATABASE_URL` et, pour reconstruire les pages après l'import, le secret `CLOUDFLARE_PAGES_DEPLOY_HOOK`.

## Écarts avec le cahier des charges

- **Imports dans GitHub Actions au lieu de Workers + Cron Triggers.** Un Worker gratuit est limité à 10 ms de CPU
  par exécution, trop peu pour lire des CSV et géocoder des milliers d'adresses.
  GitHub Actions est gratuit pour cet usage et écrit directement dans Neon.
- **Géocodeur de la Géoplateforme** à la place de `api-adresse.data.gouv.fr`, qui a été remplacé.

## Reste à faire pour clore la phase 1

- Comptes utilisateurs (Better Auth géré par Neon) et alerte email sur une adresse suivie (table `alertes` prête).
- Score de voisinage A à E.
- Calques zonage PLU (Géoportail de l'Urbanisme) et bruit.
- Vérifier le format réel des réponses Géorisques et du géocodeur (Sitadel et DVF sont vérifiés).
