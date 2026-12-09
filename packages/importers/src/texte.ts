/** "Épinal", "88160" → "epinal-88160" */
export function slugCommune(nom: string, codeInsee: string): string {
  const base = nom
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${base}-${codeInsee.toLowerCase()}`;
}

/** Accepte "2024-03-15", "15/03/2024" ou "2024-03-15 00:00:00". Renvoie "AAAA-MM-JJ" ou null. */
export function dateIso(v: string | undefined | null): string | null {
  if (!v) return null;
  const s = v.trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return null;
}

export function nombre(v: string | undefined | null): number | null {
  if (v == null || v.trim() === '') return null;
  const n = Number(v.replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export function departementDe(codeInsee: string): string {
  return codeInsee.startsWith('97') ? codeInsee.slice(0, 3) : codeInsee.slice(0, 2);
}
