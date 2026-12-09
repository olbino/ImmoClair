const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const nombre = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

export const fmtEuros = (v: number | string | null) => (v == null ? '—' : euros.format(Number(v)));
export const fmtNombre = (v: number | string | null) => (v == null ? '—' : nombre.format(Number(v)));
export const fmtDate = (v: string | null) =>
  v ? new Date(v).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
export const fmtDistance = (m: number | string) => (Number(m) < 1000 ? `${fmtNombre(m)} m` : `${(Number(m) / 1000).toFixed(1).replace('.', ',')} km`);

export const LIBELLES_DAU: Record<string, string> = {
  PC: 'Permis de construire',
  PA: "Permis d'aménager",
  PD: 'Permis de démolir',
  DP: 'Déclaration préalable',
};

/** Couleurs des marqueurs par type d'autorisation, lisibles sur fond de carte clair. */
export const COULEURS_DAU: Record<string, string> = {
  PC: '#2563eb',
  PA: '#9333ea',
  PD: '#dc2626',
  DP: '#0891b2',
};
