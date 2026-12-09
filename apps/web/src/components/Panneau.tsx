import type { Radar } from '../types';
import { COULEURS_DAU, LIBELLES_DAU, fmtDate, fmtDistance, fmtEuros, fmtNombre } from '../format';
import type { Calques } from './Carte';

function Case({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-1 text-lg font-semibold tabular-nums">{children}</div>
    </div>
  );
}

export function Panneau({ radar, calques, onCalques, selection, onSelection }: {
  radar: Radar;
  calques: Calques;
  onCalques: (c: Calques) => void;
  selection: string | null;
  onSelection: (id: string) => void;
}) {
  const { permis, ventes, risques, prix_m2_median: prix } = radar;
  const logements = permis.reduce((s, p) => s + (p.nb_logements ?? 0), 0);

  return (
    <div className="space-y-5">
      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          Dans un rayon de {radar.rayon} m{radar.commune ? ` — ${radar.commune.nom}` : ''}
        </h2>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Case label={`Autorisations (${radar.annees} ans)`}>{permis.length}</Case>
          <Case label="Logements prévus">{fmtNombre(logements)}</Case>
          <Case label="Prix médian maison">{prix.maison ? `${fmtEuros(prix.maison)}/m²` : '—'}</Case>
          <Case label="Prix médian appartement">{prix.appartement ? `${fmtEuros(prix.appartement)}/m²` : '—'}</Case>
        </div>
        <p className="mt-1 text-xs text-slate-500">Prix médians calculés sur {ventes.length} ventes des 3 dernières années.</p>
      </section>

      <fieldset className="flex gap-4 text-sm">
        <legend className="sr-only">Calques de la carte</legend>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={calques.permis} onChange={(e) => onCalques({ ...calques, permis: e.target.checked })} />
          Projets de construction
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={calques.ventes} onChange={(e) => onCalques({ ...calques, ventes: e.target.checked })} />
          Ventes récentes
        </label>
      </fieldset>

      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Risques de la commune</h2>
        {risques.length ? (
          <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white text-sm">
            {risques.map((r) => (
              <li key={`${r.type}-${r.libelle}`} className="flex justify-between gap-3 px-3 py-2">
                <span>{r.libelle}</span>
                {r.niveau && <span className="shrink-0 font-medium text-slate-700">{r.niveau}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-500">Aucun risque recensé pour cette commune.</p>
        )}
      </section>

      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Projets autour du bien</h2>
        {permis.length === 0 && <p className="mt-2 text-sm text-slate-500">Aucune autorisation d'urbanisme localisée dans ce rayon.</p>}
        <ul className="mt-2 space-y-2">
          {permis.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onSelection(p.id)}
                className={`w-full rounded-lg border bg-white p-3 text-left text-sm transition ${selection === p.id ? 'border-blue-600 ring-2 ring-blue-600/20' : 'border-slate-200 hover:border-slate-300'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-medium">
                    <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: COULEURS_DAU[p.type_dau] ?? '#475569' }} />
                    {LIBELLES_DAU[p.type_dau] ?? p.type_dau}
                  </span>
                  <span className="tabular-nums text-slate-500">{fmtDistance(p.distance_m)}</span>
                </div>
                <div className="mt-1 text-slate-700">
                  {[p.nature_projet, p.destination,
                    p.nb_logements ? `${p.nb_logements} logement${p.nb_logements > 1 ? 's' : ''}` : null,
                    p.surface_m2 ? `${fmtNombre(p.surface_m2)} m²` : null].filter(Boolean).join(' · ') || 'Détails non renseignés'}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {p.adresse ?? 'Adresse non renseignée'} · {p.etat ?? 'Statut inconnu'} le {fmtDate(p.date_autorisation ?? p.date_depot)}
                  {p.precision_geo === 'rue' && ' · position approximative (rue)'}
                </div>
              </button>
            </li>
          ))}
        </ul>
        {radar.permis_non_localises > 0 && (
          <p className="mt-2 text-xs text-slate-500">
            {radar.permis_non_localises} autre{radar.permis_non_localises > 1 ? 's' : ''} autorisation{radar.permis_non_localises > 1 ? 's' : ''} dans la commune sans adresse précise, non affichée{radar.permis_non_localises > 1 ? 's' : ''} sur la carte.
          </p>
        )}
      </section>
    </div>
  );
}
