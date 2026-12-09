import { useEffect, useState } from 'react';
import { RechercheAdresse } from './components/RechercheAdresse';
import { Carte, type Calques } from './components/Carte';
import { Panneau } from './components/Panneau';
import { Sources } from './components/Sources';
import { chargerRadar } from './api';
import type { Lieu, Radar, Rayon } from './types';

const RAYONS: Rayon[] = [200, 500, 1000];

/** L'adresse et le rayon sont gardés dans l'URL pour que le lien soit partageable. */
function lireUrl(): { lieu: Lieu | null; rayon: Rayon } {
  const q = new URLSearchParams(location.search);
  const lat = Number(q.get('lat'));
  const lon = Number(q.get('lon'));
  const r = Number(q.get('rayon'));
  return {
    lieu: q.get('adresse') && Number.isFinite(lat) && Number.isFinite(lon) && q.get('lat') ? { label: q.get('adresse')!, lat, lon } : null,
    rayon: RAYONS.includes(r as Rayon) ? (r as Rayon) : 500,
  };
}

export default function App() {
  const initial = lireUrl();
  const [lieu, setLieu] = useState<Lieu | null>(initial.lieu);
  const [rayon, setRayon] = useState<Rayon>(initial.rayon);
  const [radar, setRadar] = useState<Radar | null>(null);
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [calques, setCalques] = useState<Calques>({ permis: true, ventes: true });
  const [selection, setSelection] = useState<string | null>(null);

  useEffect(() => {
    if (!lieu) return;
    const q = new URLSearchParams({ adresse: lieu.label, lat: String(lieu.lat), lon: String(lieu.lon), rayon: String(rayon) });
    history.replaceState(null, '', `?${q}`);
    const ctrl = new AbortController();
    setChargement(true);
    setErreur(null);
    chargerRadar(lieu, rayon, ctrl.signal)
      .then((r) => { setRadar(r); setSelection(null); })
      .catch((e) => { if (e.name !== 'AbortError') setErreur(e.message); })
      .finally(() => { if (!ctrl.signal.aborted) setChargement(false); });
    return () => ctrl.abort();
  }, [lieu, rayon]);

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 md:flex-row md:items-center">
          <a href="/" className="shrink-0 text-lg font-bold tracking-tight">
            Immo<span className="text-blue-700">Clair</span>
            <span className="ml-2 text-sm font-normal text-slate-500">Radar de voisinage</span>
          </a>
          <div className="flex flex-1 gap-2">
            <RechercheAdresse valeurInitiale={lieu?.label ?? ''} onChoix={setLieu} />
            <select
              aria-label="Rayon"
              className="rounded-lg border border-slate-300 bg-white px-3 text-sm"
              value={rayon}
              onChange={(e) => setRayon(Number(e.target.value) as Rayon)}
            >
              {RAYONS.map((r) => <option key={r} value={r}>{r < 1000 ? `${r} m` : '1 km'}</option>)}
            </select>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col md:min-h-0 md:flex-row">
        <div className="relative h-[55vh] md:h-auto md:flex-1">
          <Carte lieu={lieu} rayon={rayon} radar={radar} calques={calques} selection={selection} onSelection={setSelection} />
          {chargement && (
            <div className="absolute right-3 top-3 z-[1000] rounded-md bg-white px-3 py-1.5 text-sm shadow">Chargement…</div>
          )}
        </div>
        <aside className="w-full space-y-4 overflow-y-auto border-slate-200 p-4 md:w-[420px] md:border-l">
          {erreur && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{erreur}</p>}
          {!lieu && (
            <div className="text-sm text-slate-600">
              <h1 className="text-xl font-semibold text-slate-900">Que va-t-il se passer autour du bien ?</h1>
              <p className="mt-2">Tapez une adresse pour voir les permis de construire, les risques naturels et les prix de vente réels du quartier.</p>
            </div>
          )}
          {radar && (
            <Panneau radar={radar} calques={calques} onCalques={setCalques} selection={selection} onSelection={setSelection} />
          )}
          <Sources />
        </aside>
      </main>
    </div>
  );
}
