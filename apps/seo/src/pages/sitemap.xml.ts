import type { APIRoute } from 'astro';
import { communes } from '../lib/db';

/** Sitemap unique pour la phase 1 ; à découper par département quand on dépassera 50 000 URL. */
export const GET: APIRoute = async ({ site }) => {
  const base = site!.toString().replace(/\/$/, '');
  const urls = ['/', '/radar/', '/communes/', ...(await communes()).map((c) => `/communes/${c.slug}/`)];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${base}${u}</loc></url>`).join('\n')}
</urlset>`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml' } });
};
