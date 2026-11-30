import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DropZone from './DropZone';
import {
  EXT_BY_MIME,
  IMAGE_MIME,
  LABEL_BY_MIME,
  baseName,
  downloadBlob,
  downloadMany,
  formatBytes,
  isSupportedImage,
  percentSaved,
  uid,
  type ImageMime,
} from '../../lib/utils';

type Status = 'pending' | 'processing' | 'done' | 'error';

interface Item {
  id: string;
  file: File;
  originalUrl: string;
  status: Status;
  result?: Blob;
  resultUrl?: string;
  resultName?: string;
  /** true si la versión comprimida pesaba más y se conservó la original */
  keptOriginal?: boolean;
  error?: string;
}

type OutputFormat = 'same' | ImageMime;

interface Settings {
  quality: number; // 10–100
  maxDim: number; // 0 = sin cambios
  format: OutputFormat;
}

const MAX_DIMS = [0, 3840, 2560, 1920, 1280, 800];
const MAX_FILES = 30;

export default function ImageCompressor() {
  const [items, setItems] = useState<Item[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings>({ quality: 75, maxDim: 0, format: 'same' });
  const [notice, setNotice] = useState<string | null>(null);
  const busy = useRef(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const itemsRef = useRef(items);
  itemsRef.current = items;

  // Liberar memoria al desmontar
  useEffect(
    () => () => {
      itemsRef.current.forEach((it) => {
        URL.revokeObjectURL(it.originalUrl);
        if (it.resultUrl) URL.revokeObjectURL(it.resultUrl);
      });
    },
    [],
  );

  const addFiles = useCallback((files: File[]) => {
    const valid = files.filter(isSupportedImage);
    const rejected = files.length - valid.length;
    const room = MAX_FILES - itemsRef.current.length;
    const accepted = valid.slice(0, Math.max(0, room));
    const msgs: string[] = [];
    if (rejected) msgs.push(`${rejected} archivo(s) ignorado(s): solo se admiten JPG, PNG y WebP.`);
    if (valid.length > accepted.length) msgs.push(`Máximo ${MAX_FILES} imágenes a la vez.`);
    setNotice(msgs.length ? msgs.join(' ') : null);
    if (!accepted.length) return;
    const newItems: Item[] = accepted.map((file) => ({
      id: uid(),
      file,
      originalUrl: URL.createObjectURL(file),
      status: 'pending',
    }));
    setItems((prev) => [...prev, ...newItems]);
    setSelectedId((cur) => cur ?? newItems[0].id);
  }, []);

  // Cola de procesamiento secuencial (evita bloquear el dispositivo con muchas imágenes)
  useEffect(() => {
    if (busy.current) return;
    const next = items.find((it) => it.status === 'pending');
    if (!next) return;
    busy.current = true;
    setItems((prev) => prev.map((it) => (it.id === next.id ? { ...it, status: 'processing' } : it)));

    (async () => {
      const s = settingsRef.current;
      try {
        const { default: imageCompression } = await import('browser-image-compression');
        const srcType = (IMAGE_MIME as readonly string[]).includes(next.file.type) ? (next.file.type as ImageMime) : 'image/jpeg';
        const outType: ImageMime = s.format === 'same' ? srcType : s.format;
        const compressed = await imageCompression(next.file, {
          maxSizeMB: Number.POSITIVE_INFINITY,
          maxWidthOrHeight: s.maxDim > 0 ? s.maxDim : undefined,
          initialQuality: s.quality / 100,
          alwaysKeepResolution: true,
          fileType: outType,
          useWebWorker: true,
          libURL: '/vendor/browser-image-compression.js',
          preserveExif: false,
        });

        // Si no mejora y no hay cambio de formato ni redimensión, conservamos el original
        const keepOriginal = compressed.size >= next.file.size && outType === srcType && s.maxDim === 0;
        const result: Blob = keepOriginal ? next.file : compressed;
        const resultUrl = URL.createObjectURL(result);
        const resultName = `${baseName(next.file.name)}-comprimida.${EXT_BY_MIME[outType]}`;

        setItems((prev) =>
          prev.map((it) => {
            if (it.id !== next.id) return it;
            if (it.resultUrl) URL.revokeObjectURL(it.resultUrl);
            return { ...it, status: 'done', result, resultUrl, resultName, keptOriginal: keepOriginal, error: undefined };
          }),
        );
      } catch (err) {
        console.error(err);
        setItems((prev) =>
          prev.map((it) =>
            it.id === next.id ? { ...it, status: 'error', error: 'No se pudo comprimir esta imagen. ¿Está dañada?' } : it,
          ),
        );
      } finally {
        busy.current = false;
        // Fuerza re-evaluación de la cola
        setItems((prev) => [...prev]);
      }
    })();
  }, [items]);

  // Al cambiar ajustes, recomprimir todo (con pequeño retardo para no saturar al mover el deslizador)
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const t = setTimeout(() => {
      setItems((prev) => prev.map((it) => (it.status === 'error' ? it : { ...it, status: 'pending' })));
    }, 450);
    return () => clearTimeout(t);
  }, [settings]);

  const removeItem = (id: string) => {
    setItems((prev) => {
      const it = prev.find((p) => p.id === id);
      if (it) {
        URL.revokeObjectURL(it.originalUrl);
        if (it.resultUrl) URL.revokeObjectURL(it.resultUrl);
      }
      const rest = prev.filter((p) => p.id !== id);
      if (selectedId === id) setSelectedId(rest[0]?.id ?? null);
      return rest;
    });
  };

  const clearAll = () => {
    items.forEach((it) => {
      URL.revokeObjectURL(it.originalUrl);
      if (it.resultUrl) URL.revokeObjectURL(it.resultUrl);
    });
    setItems([]);
    setSelectedId(null);
    setNotice(null);
  };

  const done = items.filter((i) => i.status === 'done' && i.result);
  const processing = items.some((i) => i.status === 'pending' || i.status === 'processing');
  const totals = useMemo(() => {
    const original = done.reduce((a, i) => a + i.file.size, 0);
    const result = done.reduce((a, i) => a + (i.result?.size ?? 0), 0);
    return { original, result, saved: percentSaved(original, result) };
  }, [done]);

  const selected = items.find((i) => i.id === selectedId) ?? items[0];

  return (
    <div className="space-y-6">
      {items.length === 0 ? (
        <DropZone
          onFiles={addFiles}
          accept="image/jpeg,image/png,image/webp"
          title="Arrastra tus imágenes aquí"
          hint="JPG, PNG o WebP · hasta 30 imágenes · también puedes pegar con Ctrl+V"
        />
      ) : (
        <>
          {/* Ajustes */}
          <div className="card grid gap-5 p-4 sm:grid-cols-3 sm:p-5">
            <div className="sm:col-span-3 lg:col-span-1">
              <label htmlFor="quality" className="label flex items-center justify-between">
                <span>Calidad</span>
                <span className="rounded-md bg-brand-50 px-2 py-0.5 text-xs font-bold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                  {settings.quality}%
                </span>
              </label>
              <input
                id="quality"
                type="range"
                min={10}
                max={100}
                step={5}
                value={settings.quality}
                onChange={(e) => setSettings((s) => ({ ...s, quality: Number(e.target.value) }))}
                className="w-full"
              />
              <div className="mt-1 flex justify-between text-xs text-slate-400">
                <span>Menor peso</span>
                <span>Mayor calidad</span>
              </div>
            </div>
            <div>
              <label htmlFor="maxdim" className="label">
                Tamaño máximo
              </label>
              <select
                id="maxdim"
                className="input"
                value={settings.maxDim}
                onChange={(e) => setSettings((s) => ({ ...s, maxDim: Number(e.target.value) }))}
              >
                {MAX_DIMS.map((d) => (
                  <option key={d} value={d}>
                    {d === 0 ? 'Mantener dimensiones' : `${d} px (lado mayor)`}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="format" className="label">
                Formato de salida
              </label>
              <select
                id="format"
                className="input"
                value={settings.format}
                onChange={(e) => setSettings((s) => ({ ...s, format: e.target.value as OutputFormat }))}
              >
                <option value="same">Mismo que el original</option>
                <option value="image/jpeg">JPG</option>
                <option value="image/webp">WebP (recomendado)</option>
                <option value="image/png">PNG</option>
              </select>
            </div>
          </div>

          {notice && <Notice text={notice} onClose={() => setNotice(null)} />}

          {/* Vista previa antes / después */}
          {selected && (
            <div className="card overflow-hidden">
              <div className="grid gap-px bg-slate-200 sm:grid-cols-2 dark:bg-slate-800">
                <Preview label="Original" url={selected.originalUrl} size={selected.file.size} />
                <Preview
                  label="Comprimida"
                  url={selected.status === 'done' ? selected.resultUrl : undefined}
                  size={selected.result?.size}
                  loading={selected.status === 'pending' || selected.status === 'processing'}
                  error={selected.error}
                  badge={
                    selected.status === 'done' && selected.result
                      ? selected.keptOriginal
                        ? 'Ya estaba optimizada'
                        : `${percentSaved(selected.file.size, selected.result.size) >= 0 ? '−' : '+'}${Math.abs(
                            percentSaved(selected.file.size, selected.result.size),
                          )}%`
                      : undefined
                  }
                />
              </div>
            </div>
          )}

          {/* Lista de archivos */}
          <ul className="card divide-y divide-slate-200 dark:divide-slate-800" aria-label="Imágenes cargadas">
            {items.map((it) => {
              const saved = it.result ? percentSaved(it.file.size, it.result.size) : 0;
              return (
                <li
                  key={it.id}
                  className={[
                    'flex items-center gap-3 p-3 transition sm:p-4',
                    selected?.id === it.id ? 'bg-brand-50/60 dark:bg-brand-500/5' : '',
                  ].join(' ')}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(it.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    aria-label={`Ver vista previa de ${it.file.name}`}
                  >
                    <img
                      src={it.originalUrl}
                      alt=""
                      className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{it.file.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {formatBytes(it.file.size)}
                        {it.status === 'done' && it.result && (
                          <>
                            {' → '}
                            <span className="font-semibold text-slate-700 dark:text-slate-200">{formatBytes(it.result.size)}</span>
                            {!it.keptOriginal && saved > 0 && (
                              <span className="ml-1.5 font-semibold text-emerald-600 dark:text-emerald-400">−{saved}%</span>
                            )}
                            {it.keptOriginal && <span className="ml-1.5 text-slate-400">(sin cambios)</span>}
                          </>
                        )}
                        {(it.status === 'pending' || it.status === 'processing') && (
                          <span className="ml-1.5 text-brand-600 dark:text-brand-400">Comprimiendo…</span>
                        )}
                        {it.status === 'error' && <span className="ml-1.5 text-red-600">Error</span>}
                      </p>
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {it.status === 'processing' || it.status === 'pending' ? (
                      <Spinner />
                    ) : it.status === 'done' && it.result ? (
                      <button
                        type="button"
                        className="btn-success px-3 py-2"
                        onClick={() => downloadBlob(it.result!, it.resultName!)}
                        aria-label={`Descargar ${it.resultName}`}
                      >
                        <DownloadIcon />
                        <span className="hidden sm:inline">Descargar</span>
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => removeItem(it.id)}
                      className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800"
                      aria-label={`Quitar ${it.file.name}`}
                    >
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                        <path d="M6 6l12 12M18 6 6 18" />
                      </svg>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Resumen y acciones */}
          <div className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="text-sm text-slate-600 dark:text-slate-400" aria-live="polite">
              {processing ? (
                <span className="inline-flex items-center gap-2">
                  <Spinner /> Comprimiendo imágenes en tu dispositivo…
                </span>
              ) : done.length ? (
                <>
                  <strong className="text-slate-900 dark:text-white">{done.length}</strong> imagen(es) ·{' '}
                  {formatBytes(totals.original)} → <strong className="text-slate-900 dark:text-white">{formatBytes(totals.result)}</strong>
                  {totals.saved > 0 && (
                    <span className="ml-2 rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
                      Ahorro del {totals.saved}%
                    </span>
                  )}
                </>
              ) : (
                'Sin resultados todavía.'
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <AddMoreButton onFiles={addFiles} />
              <button type="button" className="btn-ghost" onClick={clearAll}>
                Limpiar
              </button>
              {done.length > 1 && (
                <button
                  type="button"
                  className="btn-success"
                  disabled={processing}
                  onClick={() => downloadMany(done.map((i) => ({ blob: i.result!, name: i.resultName! })))}
                >
                  <DownloadIcon /> Descargar todas ({done.length})
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- Subcomponentes ---------- */

function Preview({
  label,
  url,
  size,
  loading,
  error,
  badge,
}: {
  label: string;
  url?: string;
  size?: number;
  loading?: boolean;
  error?: string;
  badge?: string;
}) {
  return (
    <figure className="flex flex-col bg-white dark:bg-slate-900">
      <div className="relative flex aspect-[4/3] items-center justify-center bg-[repeating-conic-gradient(#f1f5f9_0_25%,#fff_0_50%)] bg-[length:20px_20px] dark:bg-[repeating-conic-gradient(#1e293b_0_25%,#0f172a_0_50%)]">
        {loading ? (
          <div className="flex flex-col items-center gap-2 text-sm text-slate-500">
            <Spinner large />
            Procesando…
          </div>
        ) : error ? (
          <p className="px-4 text-center text-sm text-red-600">{error}</p>
        ) : url ? (
          <img src={url} alt={`Vista previa: ${label}`} className="max-h-full max-w-full object-contain" />
        ) : null}
        {badge && (
          <span className="absolute top-3 right-3 rounded-full bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white shadow">
            {badge}
          </span>
        )}
      </div>
      <figcaption className="flex items-center justify-between px-4 py-3 text-sm">
        <span className="font-semibold text-slate-700 dark:text-slate-200">{label}</span>
        <span className="text-slate-500 dark:text-slate-400">{size !== undefined ? formatBytes(size) : '—'}</span>
      </figcaption>
    </figure>
  );
}

export function Spinner({ large = false }: { large?: boolean }) {
  return (
    <svg
      className={`${large ? 'h-7 w-7' : 'h-4 w-4'} animate-spin text-brand-600 dark:text-brand-400`}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function DownloadIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4v12m0 0-4-4m4 4 4-4M4 20h16" />
    </svg>
  );
}

export function Notice({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
      <span>{text}</span>
      <button type="button" onClick={onClose} className="font-bold" aria-label="Cerrar aviso">
        ×
      </button>
    </div>
  );
}

function AddMoreButton({ onFiles }: { onFiles: (f: File[]) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="btn-ghost" onClick={() => ref.current?.click()}>
        + Añadir más
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          if (e.target.files) onFiles(Array.from(e.target.files));
          e.target.value = '';
        }}
      />
    </>
  );
}

export { LABEL_BY_MIME };
