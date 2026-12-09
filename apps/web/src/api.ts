import type { Lieu, Radar, Rayon } from './types';

const API = import.meta.env.VITE_API_URL ?? '';
// Géocodeur de la Géoplateforme (successeur de api-adresse.data.gouv.fr), appelé directement depuis le navigateur.
const GEOCODEUR = import.meta.env.VITE_GEOCODEUR_URL ?? 'https://data.geopf.fr/geocodage';

type Feature = { properties: { label: string }; geometry: { coordinates: [number, number] } };

export async function suggererAdresses(q: string, signal: AbortSignal): Promise<Lieu[]> {
  if (q.trim().length < 3) return [];
  const url = `${GEOCODEUR}/search?q=${encodeURIComponent(q)}&autocomplete=1&limit=6&index=address`;
  const rep = await fetch(url, { signal });
  if (!rep.ok) throw new Error('Recherche d’adresse indisponible.');
  const data = (await rep.json()) as { features: Feature[] };
  return data.features.map((f) => ({
    label: f.properties.label,
    lon: f.geometry.coordinates[0],
    lat: f.geometry.coordinates[1],
  }));
}

export async function chargerRadar(lieu: Lieu, rayon: Rayon, signal: AbortSignal): Promise<Radar> {
  const rep = await fetch(`${API}/api/radar?lat=${lieu.lat}&lon=${lieu.lon}&rayon=${rayon}`, { signal });
  const data = await rep.json();
  if (!rep.ok) throw new Error(data.erreur ?? 'Erreur du serveur.');
  return data as Radar;
}
