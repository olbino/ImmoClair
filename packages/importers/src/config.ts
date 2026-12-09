const liste = (v: string | undefined, defaut: string[] = []) =>
  v ? v.split(',').map((s) => s.trim()).filter(Boolean) : defaut;

export const config = {
  databaseUrl: process.env.DATABASE_URL ?? '',
  departements: liste(process.env.DEPARTEMENTS, ['88']),
  dvfAnnees: liste(process.env.DVF_ANNEES, ['2022', '2023', '2024', '2025']),
  // Liens Sitadel imposés à la main ; vide = recherche automatique sur data.gouv.fr.
  sitadelUrls: liste(process.env.SITADEL_URLS),
  // Jeu « Liste des permis de construire et autres autorisations d'urbanisme » (SDES) sur data.gouv.fr.
  sitadelJeu: process.env.SITADEL_JEU ?? '689c42fa521ccf80ce954f83',
  dataGouvApi: process.env.DATA_GOUV_API ?? 'https://www.data.gouv.fr/api/1',
  sitadelEncodage: (process.env.SITADEL_ENCODAGE ?? 'utf-8') as 'utf-8' | 'latin1',
  // Géocodeur de la Géoplateforme (successeur de api-adresse.data.gouv.fr)
  geocodeurUrl: process.env.GEOCODEUR_URL ?? 'https://data.geopf.fr/geocodage',
  geoApiUrl: process.env.GEO_API_URL ?? 'https://geo.api.gouv.fr',
  georisquesUrl: process.env.GEORISQUES_URL ?? 'https://www.georisques.gouv.fr/api/v1',
  dvfUrl: process.env.DVF_URL ?? 'https://files.data.gouv.fr/geo-dvf/latest/csv',
};

export function exigerBase() {
  if (!config.databaseUrl) {
    throw new Error('DATABASE_URL manquante : copiez .env.example en .env et renseignez la chaîne Neon.');
  }
}
