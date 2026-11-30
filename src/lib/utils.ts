/** Utilidades compartidas por las herramientas (solo cliente). */

export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const k = 1024;
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), units.length - 1);
  return `${(bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : decimals).replace('.', ',')} ${units[i]}`;
}

/** Descarga un Blob con el nombre indicado usando un enlace temporal. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Damos margen al navegador antes de liberar la memoria
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Descarga varios archivos de forma secuencial (algunos navegadores bloquean descargas simultáneas). */
export async function downloadMany(items: { blob: Blob; name: string }[]): Promise<void> {
  for (const item of items) {
    downloadBlob(item.blob, item.name);
    await new Promise((r) => setTimeout(r, 350));
  }
}

export function baseName(filename: string): string {
  const i = filename.lastIndexOf('.');
  return i > 0 ? filename.slice(0, i) : filename;
}

export function uid(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export const IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type ImageMime = (typeof IMAGE_MIME)[number];

export const EXT_BY_MIME: Record<ImageMime, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const LABEL_BY_MIME: Record<ImageMime, string> = {
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
  'image/webp': 'WebP',
};

export function isSupportedImage(file: File): boolean {
  return (IMAGE_MIME as readonly string[]).includes(file.type) || /\.(jpe?g|png|webp)$/i.test(file.name);
}

/** Comprueba si el navegador puede codificar un formato en <canvas> (p. ej. WebP en Safari antiguo). */
export function canEncode(mime: ImageMime): boolean {
  if (typeof document === 'undefined') return true;
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  return c.toDataURL(mime).startsWith(`data:${mime}`);
}

export function percentSaved(original: number, result: number): number {
  if (!original) return 0;
  return Math.round((1 - result / original) * 100);
}
