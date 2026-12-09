import { useEffect } from 'react';
import { Circle, CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import type { Lieu, Radar, Rayon } from '../types';
import { COULEURS_DAU, LIBELLES_DAU, fmtDate, fmtDistance, fmtEuros, fmtNombre } from '../format';

export type Calques = { permis: boolean; ventes: boolean };

const VOSGES: [number, number] = [48.17, 6.45];

function Cadrage({ lieu, rayon }: { lieu: Lieu | null; rayon: Rayon }) {
  const map = useMap();
  useEffect(() => {
    if (!lieu) return;
    const zoom = rayon === 200 ? 17 : rayon === 500 ? 16 : 15;
    map.setView([lieu.lat, lieu.lon], zoom);
  }, [lieu, rayon, map]);
  return null;
}

function SuiviSelection({ radar, selection }: { radar: Radar | null; selection: string | null }) {
  const map = useMap();
  useEffect(() => {
    const p = radar?.permis.find((x) => x.id === selection);
    if (p) map.panTo([p.lat, p.lon]);
  }, [radar, selection, map]);
  return null;
}

export function Carte({ lieu, rayon, radar, calques, selection, onSelection }: {
  lieu: Lieu | null;
  rayon: Rayon;
  radar: Radar | null;
  calques: Calques;
  selection: string | null;
  onSelection: (id: string) => void;
}) {
  return (
    <MapContainer center={VOSGES} zoom={9} className="h-full w-full" scrollWheelZoom>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">contributeurs OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Cadrage lieu={lieu} rayon={rayon} />
      <SuiviSelection radar={radar} selection={selection} />
      {lieu && (
        <>
          <Circle center={[lieu.lat, lieu.lon]} radius={rayon} pathOptions={{ color: '#0f172a', weight: 1.5, fillOpacity: 0.04, dashArray: '6 4' }} />
          <CircleMarker center={[lieu.lat, lieu.lon]} radius={7} pathOptions={{ color: '#fff', weight: 2, fillColor: '#0f172a', fillOpacity: 1 }}>
            <Popup>{lieu.label}</Popup>
          </CircleMarker>
        </>
      )}

      {calques.ventes && radar?.ventes.map((v) => (
        <CircleMarker key={v.id_mutation} center={[v.lat, v.lon]} radius={4}
          pathOptions={{ color: '#fff', weight: 1, fillColor: '#16a34a', fillOpacity: 0.9 }}>
          <Popup>
            <strong>{v.type_local} vendue {fmtEuros(v.valeur_fonciere)}</strong><br />
            {fmtNombre(v.surface_bati)} m² · {fmtEuros(v.prix_m2)}/m²<br />
            {fmtDate(v.date_mutation)} · {fmtDistance(v.distance_m)}
          </Popup>
        </CircleMarker>
      ))}

      {calques.permis && radar?.permis.map((p) => (
        <CircleMarker key={p.id} center={[p.lat, p.lon]} radius={selection === p.id ? 10 : 7}
          eventHandlers={{ click: () => onSelection(p.id) }}
          pathOptions={{ color: '#fff', weight: 2, fillColor: COULEURS_DAU[p.type_dau] ?? '#475569', fillOpacity: 0.95 }}>
          <Popup>
            <strong>{LIBELLES_DAU[p.type_dau] ?? p.type_dau}</strong>
            {p.nb_logements ? ` · ${p.nb_logements} logement${p.nb_logements > 1 ? 's' : ''}` : ''}<br />
            {p.adresse ?? 'Adresse non renseignée'}<br />
            {p.etat ?? 'Statut inconnu'} · {fmtDate(p.date_autorisation ?? p.date_depot)} · {fmtDistance(p.distance_m)}
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
