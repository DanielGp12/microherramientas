// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// Cambia esta URL por tu dominio final o define PUBLIC_SITE_URL en Cloudflare Pages.
const SITE_URL = process.env.PUBLIC_SITE_URL || 'https://microherramientas.pages.dev';

export default defineConfig({
  site: SITE_URL,
  output: 'static',
  trailingSlash: 'never',
  build: {
    // Genera /comprimir-imagen.html → URLs limpias sin barra final en Cloudflare Pages
    format: 'file',
    inlineStylesheets: 'auto',
  },
  integrations: [
    react(),
    sitemap({
      filter: (page) => !page.includes('/404'),
      changefreq: 'monthly',
      priority: 0.7,
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
