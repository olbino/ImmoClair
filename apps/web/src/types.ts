export type Lieu = { label: string; lat: number; lon: number };
export type Rayon = 200 | 500 | 1000;

export type Permis = {
  id: string; // bigserial, renvoyé en texte par Postgres
  num_dau: string;
  type_dau: 'PC' | 'PA' | 'PD' | 'DP' | string;
  etat: string | null;
  date_depot: string | null;
  date_autorisation: string | null;
  adresse: string | null;
  nature_projet: string | null;
  destination: string | null;
  nb_logements: number | null;
  surface_m2: string | null;
  precision_geo: 'adresse' | 'rue';
  lat: number;
  lon: number;
  distance_m: string;
};

export type Vente = {
  id_mutation: string;
  date_mutation: string;
  type_local: 'Maison' | 'Appartement';
  valeur_fonciere: string;
  surface_bati: string;
  nb_pieces: number | null;
  prix_m2: string;
  adresse: string | null;
  lat: number;
  lon: number;
  distance_m: string;
};

export type Risque = { type: string; libelle: string; niveau: string | null };

export type Radar = {
  centre: { lat: number; lon: number };
  rayon: Rayon;
  annees: number;
  commune: { code_insee: string; nom: string; slug: string } | null;
  permis: Permis[];
  permis_non_localises: number;
  ventes: Vente[];
  prix_m2_median: { maison: number | null; appartement: number | null };
  risques: Risque[];
};
