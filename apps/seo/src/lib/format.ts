export const LIBELLES_DAU: Record<string, string> = {
  PC: 'Permis de construire', PA: "Permis d'aménager", PD: 'Permis de démolir', DP: 'Déclaration préalable',
};
const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
export const fmtEuros = (v: number | string | null) => (v == null ? '—' : euros.format(Number(v)));
export const fmtNombre = (v: number | string | null) =>
  v == null ? '—' : new Intl.NumberFormat('fr-FR').format(Math.round(Number(v)));
export const fmtDate = (v: string | Date | null) =>
  v ? new Date(v).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'date inconnue';
export const lienRadar = (nom: string, lat: number | null, lon: number | null) =>
  lat == null || lon == null
    ? '/radar/'
    : `/radar/?${new URLSearchParams({ adresse: nom, lat: String(lat), lon: String(lon), rayon: '1000' })}`;
