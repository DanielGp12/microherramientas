// Copia el script de browser-image-compression a /public/vendor para que el Web Worker
// se cargue desde tu propio dominio (sin depender de CDNs externos → más privacidad y compatible con CSP).
import { copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = resolve(root, 'node_modules/browser-image-compression/dist/browser-image-compression.js');
const destDir = resolve(root, 'public/vendor');

if (!existsSync(src)) {
  console.warn('[copy-vendor] No se encontró browser-image-compression. ¿Ejecutaste npm install?');
  process.exit(0);
}

mkdirSync(destDir, { recursive: true });
copyFileSync(src, resolve(destDir, 'browser-image-compression.js'));
console.log('[copy-vendor] browser-image-compression.js copiado a public/vendor/');
