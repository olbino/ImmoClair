export const RAYONS = [200, 500, 1000] as const;
export type Rayon = (typeof RAYONS)[number];

export type ParamsRadar = { lat: number; lon: number; rayon: Rayon; annees: number };

/** Valide les paramètres de /api/radar. Renvoie un message d'erreur ou les valeurs. */
export function lireParamsRadar(q: URLSearchParams): ParamsRadar | { erreur: string } {
  const lat = Number(q.get('lat'));
  const lon = Number(q.get('lon'));
  const rayon = Number(q.get('rayon') ?? 500);
  const annees = Number(q.get('annees') ?? 3);
  if (!q.get('lat') || !q.get('lon') || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return { erreur: 'Paramètres lat et lon obligatoires.' };
  }
  // Emprise de la France métropolitaine et des DOM, large.
  if (lat < -22 || lat > 52 || lon < -62 || lon > 56) return { erreur: 'Coordonnées hors de France.' };
  if (!RAYONS.includes(rayon as Rayon)) return { erreur: `Rayon autorisé : ${RAYONS.join(', ')} m.` };
  if (!Number.isInteger(annees) || annees < 1 || annees > 10) return { erreur: 'annees doit être entre 1 et 10.' };
  return { lat, lon, rayon: rayon as Rayon, annees };
}

export function mediane(valeurs: number[]): number | null {
  if (!valeurs.length) return null;
  const t = [...valeurs].sort((a, b) => a - b);
  const m = Math.floor(t.length / 2);
  return t.length % 2 ? t[m] : Math.round((t[m - 1] + t[m]) / 2);
}
