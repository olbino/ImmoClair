-- ImmoClair — Phase 1 : Radar de voisinage
-- Base Neon (Postgres + PostGIS), région UE.
-- Aucun fichier dans la base : uniquement des données (limite 1 Go de l'offre gratuite).

CREATE EXTENSION IF NOT EXISTS postgis;

-- Communes (référentiel geo.api.gouv.fr)
CREATE TABLE IF NOT EXISTS communes (
  code_insee     text PRIMARY KEY,
  nom            text NOT NULL,
  slug           text NOT NULL UNIQUE,          -- ex. "epinal-88160", utilisé par les pages SEO
  departement    text NOT NULL,
  codes_postaux  text[] NOT NULL DEFAULT '{}',
  population     integer,
  centre         geography(Point, 4326),
  maj            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS communes_departement_idx ON communes (departement);

-- Projets d'urbanisme (Sitadel : permis de construire, d'aménager, de démolir)
CREATE TABLE IF NOT EXISTS projets_urbanisme (
  id                 bigserial PRIMARY KEY,
  num_dau            text NOT NULL UNIQUE,      -- numéro de l'autorisation
  type_dau           text NOT NULL,             -- PC, PA, PD, DP
  etat               text,                      -- autorisé, annulé, commencé, terminé…
  date_depot         date,
  date_autorisation  date,
  code_insee         text NOT NULL REFERENCES communes (code_insee),
  adresse            text,
  parcelle           text,                      -- section + numéro cadastral
  nature_projet      text,                      -- construction neuve, extension…
  destination        text,                      -- logement, commerce, bureaux…
  nb_logements       integer,
  surface_m2         numeric,                   -- surface de plancher créée
  geom               geography(Point, 4326),
  precision_geo      text NOT NULL DEFAULT 'commune', -- 'adresse', 'rue' ou 'commune'
  donnees            jsonb NOT NULL DEFAULT '{}'::jsonb, -- ligne source complète
  maj                timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS projets_geom_idx ON projets_urbanisme USING gist (geom);
CREATE INDEX IF NOT EXISTS projets_commune_date_idx ON projets_urbanisme (code_insee, date_autorisation DESC);

-- Risques par commune (Géorisques)
CREATE TABLE IF NOT EXISTS risques (
  code_insee  text NOT NULL REFERENCES communes (code_insee),
  type        text NOT NULL,     -- 'gaspar', 'radon', 'sismicite', 'catnat'
  libelle     text NOT NULL,
  niveau      text,              -- ex. "Zone 3", "Moyen", nombre d'arrêtés…
  details     jsonb NOT NULL DEFAULT '{}'::jsonb,
  maj         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (code_insee, type, libelle)
);

-- Ventes réelles (DVF géolocalisées, une ligne par mutation de maison ou d'appartement)
CREATE TABLE IF NOT EXISTS ventes (
  id_mutation     text PRIMARY KEY,
  date_mutation   date NOT NULL,
  code_insee      text NOT NULL REFERENCES communes (code_insee),
  type_local      text NOT NULL,     -- 'Maison' ou 'Appartement'
  valeur_fonciere numeric NOT NULL,
  surface_bati    numeric NOT NULL,
  nb_pieces       integer,
  prix_m2         numeric GENERATED ALWAYS AS (round(valeur_fonciere / NULLIF(surface_bati, 0))) STORED,
  adresse         text,
  geom            geography(Point, 4326)
);
CREATE INDEX IF NOT EXISTS ventes_geom_idx ON ventes USING gist (geom);
CREATE INDEX IF NOT EXISTS ventes_commune_date_idx ON ventes (code_insee, date_mutation DESC);

-- Journal des imports
CREATE TABLE IF NOT EXISTS imports_journal (
  id              bigserial PRIMARY KEY,
  source          text NOT NULL,
  debut           timestamptz NOT NULL DEFAULT now(),
  fin             timestamptz,
  statut          text NOT NULL DEFAULT 'en_cours', -- 'en_cours', 'ok', 'erreur'
  lignes_lues     integer NOT NULL DEFAULT 0,
  lignes_ecrites  integer NOT NULL DEFAULT 0,
  message         text
);

-- Adresses suivies pour les alertes (1 gratuite par compte). Le compte vient de Better Auth.
CREATE TABLE IF NOT EXISTS alertes (
  id          bigserial PRIMARY KEY,
  user_id     text NOT NULL,
  adresse     text NOT NULL,
  geom        geography(Point, 4326) NOT NULL,
  rayon_m     integer NOT NULL DEFAULT 500 CHECK (rayon_m IN (200, 500, 1000)),
  cree_le     timestamptz NOT NULL DEFAULT now(),
  dernier_envoi timestamptz
);
CREATE INDEX IF NOT EXISTS alertes_user_idx ON alertes (user_id);

-- Statistiques par commune pour les pages SEO (recalculée après chaque import)
CREATE OR REPLACE VIEW communes_stats AS
SELECT
  c.code_insee,
  c.nom,
  c.slug,
  c.departement,
  c.population,
  ST_Y(c.centre::geometry) AS lat,
  ST_X(c.centre::geometry) AS lon,
  (SELECT count(*) FROM projets_urbanisme p
     WHERE p.code_insee = c.code_insee
       AND p.date_autorisation >= current_date - interval '12 months') AS permis_12_mois,
  (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY v.prix_m2) FROM ventes v
     WHERE v.code_insee = c.code_insee AND v.type_local = 'Maison'
       AND v.date_mutation >= current_date - interval '24 months') AS prix_m2_maison,
  (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY v.prix_m2) FROM ventes v
     WHERE v.code_insee = c.code_insee AND v.type_local = 'Appartement'
       AND v.date_mutation >= current_date - interval '24 months') AS prix_m2_appartement
FROM communes c;
