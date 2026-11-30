# MicroHerramientas — Hub de Micro-Herramientas 100% en el navegador

> **Demo en vivo:** [https://microherramientas.pages.dev/](https://microherramientas.pages.dev/)

**MicroHerramientas** es una aplicación web estática de utilidades rápidas para imágenes, documentos PDF y códigos QR que funciona **íntegramente en el navegador del usuario** (*client-side*). Ningún archivo se sube a servidores externos: todo se procesa localmente en la memoria del dispositivo, priorizando la **privacidad**, la **velocidad de carga** y el **SEO técnico**.

---

## ¿De qué trata el proyecto?

La mayoría de webs de conversión y compresión obligan a subir fotos o documentos personales a servidores de terceros, esperar colas y lidiar con límites diarios o marcas de agua. **MicroHerramientas** resuelve ese problema ejecutando todo el procesamiento directamente en el navegador mediante JavaScript y Web Workers:

- **100% privado:** tus imágenes y PDF nunca salen de tu ordenador o móvil (incluso funciona sin conexión una vez cargada la página).
- **Ultrarrápido y ligero:** construido con arquitectura de islas en **Astro** (HTML estático puro por defecto + **React** solo en los controles interactivos).
- **SEO técnico y monetización:** cada herramienta vive en su propia ruta semántica con metaetiquetas Open Graph, datos estructurados JSON-LD (`WebApplication`, `HowTo`, `FAQPage`, `BreadcrumbList`), sitemap automático, contenido útil anti-*thin content* y soporte integrado para anuncios (Monetag / AdSense / Adsterra).
- **Diseño moderno y responsivo:** interfaz *mobile-first* con modo claro/oscuro, fondo neón animado en CSS puro y tarjetas con efecto cristal (*glassmorphism*).

---

## Capturas de pantalla

### Inicio (Dashboard)
![Dashboard principal de MicroHerramientas](docs/screenshots/inicio.png)

### Comprimir imagen (`/comprimir-imagen`)
![Herramienta Comprimir imagen](docs/screenshots/comprimir-imagen.png)

### Generador de códigos QR (`/generador-qr`)
![Herramienta Generador de códigos QR](docs/screenshots/generador-qr.png)

### Unir PDF (`/unir-pdf`)
![Herramienta Unir PDF](docs/screenshots/unir-pdf.png)

---

## Herramientas incluidas

| Ruta | Herramienta | Qué hace | Tecnología |
| --- | --- | --- | --- |
| `/` | **Dashboard** | Acceso rápido a todas las utilidades y resumen de privacidad. | Astro + Tailwind CSS |
| `/comprimir-imagen` | **Comprimir imagen** | Reduce el peso de JPG, PNG y WebP con control de calidad, redimensión, vista previa antes/después y descarga en lote. | `browser-image-compression` (Web Worker local) |
| `/convertir-imagen` | **Convertir imagen** | Convierte imágenes en lote entre PNG, JPG y WebP con arrastrar y soltar y color de fondo para transparencias. | HTML5 `<canvas>` |
| `/unir-pdf` | **Unir PDF** | Combina múltiples PDF en un solo documento, permite reordenarlos (arrastrar o flechas) y detecta archivos protegidos. | `pdf-lib` |
| `/generador-qr` | **Generador de QR** | Genera códigos QR estáticos (sin caducidad) para URL o texto con colores personalizados, aviso de contraste y descarga en PNG y SVG. | `qrcode` |

Además incluye páginas legales estáticas (`/privacidad`, `/terminos`, `/contacto`), página `404`, `robots.txt`, `sitemap-index.xml`, `ads.txt` y cabeceras de caché/seguridad (`public/_headers`) para Cloudflare Pages.

---

## Stack tecnológico

- **Framework:** [Astro](https://astro.build/) (`output: 'static'`)
- **Islas interactivas:** [React 19](https://react.dev/) + TypeScript
- **Estilos:** [Tailwind CSS v4](https://tailwindcss.com/)
- **Librerías 100% client-side:** `browser-image-compression`, `pdf-lib`, `qrcode`
- **Hosting y analítica:** [Cloudflare Pages](https://pages.cloudflare.com/) + Cloudflare Web Analytics
- **SEO y monetización:** `@astrojs/sitemap`, Google Search Console, Monetag

---

## Desarrollo local

Requiere **Node.js 22+**.

```bash
npm install
npm run dev
```

Para compilar la versión estática en `dist/` y previsualizarla localmente:

```bash
npm run build
npm run preview
```

---

## Despliegue en Cloudflare Pages

1. Conecta este repositorio en [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Configura el build:
   - **Framework preset:** `Astro`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
3. En **Environment variables** añade:
   - `NODE_VERSION` = `22`
   - *(Opcional)* `PUBLIC_SITE_URL` = `https://tudominio.com` si conectas un dominio propio.
4. Pulsa **Save and Deploy**. Cada `git push` a `main` actualiza la web automáticamente.

---

## Configuración de anuncios

- **Script global en `<head>` (Monetag / AdSense):** se configura en `src/layouts/BaseLayout.astro` (usando `is:inline`).
- **Bloques inline opcionales (AdSense / Adsterra):** componente reutilizable `src/components/AdSlot.astro` con alturas reservadas anti-CLS.
- **Interruptor general:** propiedad `adsEnabled` en `src/config/site.ts`.
- **Archivo `ads.txt`:** en `public/ads.txt`.

---

## Autor

Proyecto desarrollado por **Daniel Gonzales Palma**, estudiante de la **Universidad Nacional Micaela Bastidas de Apurímac (UNAMBA)**.

- **GitHub:** [@DanielGp12](https://github.com/DanielGp12)
- **Web en producción:** [https://microherramientas.pages.dev/](https://microherramientas.pages.dev/)
