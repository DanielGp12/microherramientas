/**
 * Configuración global del sitio.
 * Cambia SITE_URL por tu dominio final (o define la variable de entorno PUBLIC_SITE_URL en Cloudflare Pages).
 */
export const SITE = {
  name: 'MicroHerramientas',
  tagline: 'Herramientas gratis 100% en tu navegador',
  description:
    'Comprime y convierte imágenes, une PDF y genera códigos QR gratis. Todo se procesa en tu navegador: tus archivos nunca salen de tu dispositivo.',
  url: (import.meta.env.PUBLIC_SITE_URL as string | undefined) ?? 'https://microherramientas.pages.dev',
  locale: 'es_ES',
  lang: 'es',
  contactEmail: 'contacto@tudominio.com',
  ogImage: '/og-image.jpg',
  /** Pon en true cuando pegues tus scripts de anuncios para ocultar el texto "Espacio publicitario". */
  adsEnabled: false,
} as const;

export type ToolId = 'comprimir-imagen' | 'convertir-imagen' | 'unir-pdf' | 'generador-qr';

export interface ToolMeta {
  id: ToolId;
  href: `/${string}`;
  name: string;
  short: string;
  icon: 'compress' | 'convert' | 'pdf' | 'qr';
  badge: string;
}

export const TOOLS: ToolMeta[] = [
  {
    id: 'comprimir-imagen',
    href: '/comprimir-imagen',
    name: 'Comprimir imagen',
    short: 'Reduce el peso de tus JPG, PNG y WebP sin perder calidad visible.',
    icon: 'compress',
    badge: 'JPG · PNG · WebP',
  },
  {
    id: 'convertir-imagen',
    href: '/convertir-imagen',
    name: 'Convertir imagen',
    short: 'Convierte imágenes entre PNG, JPG y WebP en lote con arrastrar y soltar.',
    icon: 'convert',
    badge: 'En lote',
  },
  {
    id: 'unir-pdf',
    href: '/unir-pdf',
    name: 'Unir PDF',
    short: 'Combina varios PDF en un solo documento y ordénalos a tu gusto.',
    icon: 'pdf',
    badge: 'Sin límites',
  },
  {
    id: 'generador-qr',
    href: '/generador-qr',
    name: 'Generador de QR',
    short: 'Crea códigos QR personalizados para URL o texto y descárgalos en PNG o SVG.',
    icon: 'qr',
    badge: 'PNG · SVG',
  },
];
