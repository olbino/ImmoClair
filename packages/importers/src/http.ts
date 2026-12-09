/** fetch avec 3 nouvelles tentatives et délai croissant (les API publiques limitent le débit). */
export async function recuperer(url: string, init?: RequestInit, essais = 4): Promise<Response> {
  let derniere: unknown;
  for (let i = 0; i < essais; i++) {
    try {
      const rep = await fetch(url, init);
      if (rep.ok) return rep;
      if (rep.status === 404) return rep;
      if (rep.status !== 429 && rep.status < 500) {
        throw new Error(`${url} → HTTP ${rep.status} : ${(await rep.text()).slice(0, 200)}`);
      }
      derniere = new Error(`${url} → HTTP ${rep.status}`);
    } catch (e) {
      derniere = e;
    }
    await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
  }
  throw derniere;
}

export async function json<T>(url: string): Promise<T | null> {
  const rep = await recuperer(url);
  if (rep.status === 404) return null;
  return (await rep.json()) as T;
}

/** Exécute fn sur chaque élément avec au plus `n` appels en parallèle. */
export async function parallele<T>(items: T[], n: number, fn: (item: T) => Promise<void>) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) await fn(items[i++]);
    }),
  );
}
