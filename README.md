# MicroHerramientas — Hub de Micro-Herramientas 100% en el navegador

Sitio web estático construido con **Astro**, **Tailwind CSS** y **React** (islas interactivas). Todas las herramientas procesan los archivos localmente en el navegador del usuario (sin backend, sin subir archivos), listo para monetizar con anuncios y desplegarse gratis en **Cloudflare Pages**.

## Herramientas incluidas

- **`/`** — Dashboard principal con acceso a todas las herramientas.
- **`/comprimir-imagen`** — Comprimir imágenes JPG, PNG y WebP con control de calidad, redimensionado opcional, vista previa antes/después y descarga directa (`browser-image-compression`).
- **`/convertir-imagen`** — Convertir imágenes entre PNG, JPG y WebP en lote con arrastrar y soltar (`<canvas>` nativo).
- **`/unir-pdf`** — Subir varios PDF, reordenarlos (arrastrando o con flechas) y combinarlos en un solo archivo (`pdf-lib`).
- **`/generador-qr`** — Crear códigos QR personalizados para URL o texto con descarga en PNG y SVG (`qrcode`).
- **`/privacidad`**, **`/terminos`**, **`/contacto`** — Páginas legales obligatorias para AdSense.

## Desarrollo local

Requiere **Node.js 22+**.

```bash
npm install
npm run dev
```

Para generar el sitio estático en `dist/` y probarlo:

```bash
npm run build
npm run preview
```

---

## Despliegue gratuito en Cloudflare Pages

1. Sube este repositorio a **GitHub** (o GitLab).
2. Entra en el panel de [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Selecciona tu repositorio y configura el build así:
   - **Framework preset:** `Astro`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. En **Environment variables** añade:
   - `NODE_VERSION` = `22` (recomendado; también está indicado en `.nvmrc`).
   - `PUBLIC_SITE_URL` = `https://tudominio.com` (tu dominio final, sin barra al final; se usa para el sitemap, `robots.txt`, etiquetas canónicas y Open Graph).
5. Pulsa **Save and Deploy**. En menos de un minuto tendrás el sitio en línea con HTTPS y CDN global.
6. *(Opcional)* En **Custom domains** conecta tu dominio propio y actualiza `contactEmail` en `src/config/site.ts`.

---

## Dónde pegar los scripts de anuncios (AdSense / Adsterra)

El proyecto ya tiene los espacios reservados con altura mínima fija (para evitar saltos de diseño / CLS) arriba y debajo de cada herramienta, sin estorbar los botones de descarga.

1. **Script global en el `<head>`:**
   Abre `src/layouts/BaseLayout.astro` y pega el script de tu red publicitaria en el bloque marcado como `SCRIPTS DE ANUNCIOS (HEAD)`. En Astro añade siempre el atributo `is:inline`, por ejemplo:
   ```html
   <script
     is:inline
     async
     src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-XXXXXXXXXXXXXXXX"
     crossorigin="anonymous"
   ></script>
   ```
2. **Código de cada bloque de anuncio:**
   Abre `src/components/AdSlot.astro` y pega tu etiqueta `<ins class="adsbygoogle">…</ins>` (o el código de Adsterra) donde indica `PEGA AQUÍ TU CÓDIGO DE ANUNCIO`. Puedes usar la prop `id` (como `comprimir-imagen-top`, `comprimir-imagen-bottom`, etc.) para asignar un `data-ad-slot` distinto a cada ubicación.
3. **Activar los anuncios:**
   En `src/config/site.ts`, cambia `adsEnabled: false` a `adsEnabled: true` para reemplazar el placeholder *"Espacio publicitario"* por tus bloques reales.
4. **Archivo `ads.txt`:**
   Edita `public/ads.txt` con la línea que te indique AdSense (`google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0`).
5. **Datos de contacto y dominio:**
   Antes de solicitar la revisión de AdSense, actualiza `contactEmail` y la URL por defecto en `src/config/site.ts`.
