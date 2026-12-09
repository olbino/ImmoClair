import { config } from './config.js';
import { recuperer } from './http.js';
import { parse } from 'csv-parse/sync';

export type AdresseAGeocoder = { id: string; adresse: string | null; code_insee: string };
export type Position = { lon: number; lat: number; precision: 'adresse' | 'rue' };

const SCORE_MIN = 0.5;

function echapper(v: string) {
  return `"${v.replace(/"/g, '""')}"`;
}

/**
 * Géocodage par lots via l'endpoint CSV de la Géoplateforme (même format que l'ancienne API Adresse).
 * Le filtre par code INSEE évite de placer un permis dans une commune homonyme.
 */
export async function geocoder(adresses: AdresseAGeocoder[], taille = 2000): Promise<Map<string, Position>> {
  const res = new Map<string, Position>();
  const valides = adresses.filter((a) => a.adresse && a.adresse.length > 3);
  for (let i = 0; i < valides.length; i += taille) {
    const lot = valides.slice(i, i + taille);
    const csv = ['id,adresse,citycode', ...lot.map((a) => [a.id, echapper(a.adresse!), a.code_insee].join(','))].join('\n');
    const form = new FormData();
    form.append('data', new Blob([csv], { type: 'text/csv' }), 'adresses.csv');
    form.append('columns', 'adresse');
    form.append('citycode', 'citycode');
    let lignes: Record<string, string>[];
    try {
      const rep = await recuperer(`${config.geocodeurUrl}/search/csv`, { method: 'POST', body: form });
      lignes = parse(await rep.text(), { columns: true, bom: true }) as Record<string, string>[];
    } catch (e) {
      // Un lot en échec ne bloque pas l'import : ses permis seront rattachés à leur commune.
      console.warn(`  géocodage du lot ${i / taille + 1} en échec : ${e instanceof Error ? e.message : e}`);
      continue;
    }
    for (const l of lignes) {
      const score = Number(l.result_score);
      const lon = Number(l.longitude);
      const lat = Number(l.latitude);
      if (!(score >= SCORE_MIN) || !Number.isFinite(lon) || !Number.isFinite(lat)) continue;
      if (l.result_citycode && l.result_citycode !== l.citycode) continue;
      const type = l.result_type;
      if (type !== 'housenumber' && type !== 'street') continue;
      res.set(l.id, { lon, lat, precision: type === 'housenumber' ? 'adresse' : 'rue' });
    }
    console.log(`  géocodé ${Math.min(i + taille, valides.length)}/${valides.length}`);
  }
  return res;
}
