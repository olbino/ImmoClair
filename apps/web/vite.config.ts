import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // Le radar est servi sous /radar/ à côté des pages SEO (un seul projet Cloudflare Pages).
  base: '/radar/',
  plugins: [react(), tailwindcss()],
  // En local, /api est renvoyé vers le Worker lancé par `npm run dev:api`.
  server: { proxy: { '/api': 'http://localhost:8787' } },
});
