import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DropZone from './DropZone';
import { DownloadIcon, Notice, Spinner } from './ImageCompressor';
import {
  EXT_BY_MIME,
  LABEL_BY_MIME,
  baseName,
  canEncode,
  downloadBlob,
  downloadMany,
  formatBytes,
  isSupportedImage,
  uid,
  type ImageMime,
} from '../../lib/utils';

type Status = 'ready' | 'processing' | 'done' | 'error';

interface Item {
  id: string;
  file: File;
  thumbUrl: string;
  status: Status;
  result?: Blob;
  resultName?: string;
  error?: string;
  /** formato con el que se generó el resultado (para detectar cambios de ajustes) */
  convertedTo?: ImageMime;
}

const TARGETS: ImageMime[] = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_FILES = 50;

/** Dibuja la imagen en un canvas y la exporta al formato elegido. Todo ocurre en memoria local. */
async function convertImage(file: File, to: ImageMime, quality: number, background: string): Promise<Blob> {
  let source: ImageBitmap | HTMLImageElement;
  let width: number;
  let height: number;

  if ('createImageBitmap' in window) {
    source = await createImageBitmap(file);
    width = source.width;
    height = source.height;
  } else {
    const url = URL.createObjectURL(file);
    try {
      source = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = url;
      });
      width = source.naturalWidth;
      height = source.naturalHeight;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas no disponible');

  // JPG no admite transparencia: rellenamos con el color de fondo elegido
  if (to === 'image/jpeg') {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(source, 0, 0);
  if ('close' in source) source.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, to, to === 'image/png' ? undefined : quality / 100),
  );
  canvas.width = canvas.height = 0; // libera memoria en Safari
  if (!blob) throw new Error('El navegador no pudo generar la imagen');
  return blob;
}

export default function ImageConverter() {
  const [items, setItems] = useState<Item[]>([]);
  const [target, setTarget] = useState<ImageMime>('image/webp');
  const [quality, setQuality] = useState(90);
  const [background, setBackground] = useState('#ffffff');
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [webpSupported, setWebpSupported] = useState(true);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => {
    const ok = canEncode('image/webp');
    setWebpSupported(ok);
    if (!ok) setTarget('image/jpeg');
  }, []);

  useEffect(() => () => itemsRef.current.forEach((it) => URL.revokeObjectURL(it.thumbUrl)), []);

  const addFiles = useCallback((files: File[]) => {
    const valid = files.filter(isSupportedImage);
    const rejected = files.length - valid.length;
    const room = MAX_FILES - itemsRef.current.length;
    const accepted = valid.slice(0, Math.max(0, room));
    const msgs: string[] = [];
    if (rejected) msgs.push(`${rejected} archivo(s) ignorado(s): solo se admiten PNG, JPG y WebP.`);
    if (valid.length > accepted.length) msgs.push(`Máximo ${MAX_FILES} imágenes por lote.`);
    setNotice(msgs.length ? msgs.join(' ') : null);
    setItems((prev) => [
      ...prev,
      ...accepted.map((file) => ({ id: uid(), file, thumbUrl: URL.createObjectURL(file), status: 'ready' as Status })),
    ]);
  }, []);

  // Si cambian los ajustes, los resultados anteriores dejan de ser válidos
  useEffect(() => {
    setItems((prev) =>
      prev.map((it) => (it.status === 'done' ? { ...it, status: 'ready', result: undefined, resultName: undefined } : it)),
    );
  }, [target, quality, background]);

  const convertAll = async () => {
    setRunning(true);
    const queue = itemsRef.current.filter((it) => it.status !== 'done');
    for (const it of queue) {
      setItems((prev) => prev.map((p) => (p.id === it.id ? { ...p, status: 'processing', error: undefined } : p)));
      try {
        const blob = await convertImage(it.file, target, quality, background);
        const resultName = `${baseName(it.file.name)}.${EXT_BY_MIME[target]}`;
        setItems((prev) =>
          prev.map((p) => (p.id === it.id ? { ...p, status: 'done', result: blob, resultName, convertedTo: target } : p)),
        );
      } catch (err) {
        console.error(err);
        setItems((prev) =>
          prev.map((p) => (p.id === it.id ? { ...p, status: 'error', error: 'No se pudo convertir este archivo.' } : p)),
        );
      }
      // Cede el hilo para que la interfaz siga fluida
      await new Promise((r) => setTimeout(r, 0));
    }
    setRunning(false);
  };

  const removeItem = (id: string) =>
    setItems((prev) => {
      const it = prev.find((p) => p.id === id);
      if (it) URL.revokeObjectURL(it.thumbUrl);
      return prev.filter((p) => p.id !== id);
    });

  const clearAll = () => {
    items.forEach((it) => URL.revokeObjectURL(it.thumbUrl));
    setItems([]);
    setNotice(null);
  };

  const done = useMemo(() => items.filter((i) => i.status === 'done' && i.result), [items]);
  const pendingCount = items.filter((i) => i.status !== 'done').length;
  const isLossy = target !== 'image/png';

  return (
    <div className="space-y-6">
      {/* Ajustes */}
      <div className="card grid gap-5 p-4 sm:p-5 md:grid-cols-3">
        <fieldset className="md:col-span-1">
          <legend className="label">Convertir a</legend>
          <div className="grid grid-cols-3 gap-2" role="radiogroup">
            {TARGETS.map((t) => {
              const disabled = t === 'image/webp' && !webpSupported;
              return (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={target === t}
                  disabled={disabled || running}
                  onClick={() => setTarget(t)}
                  className={[
                    'rounded-xl border px-3 py-2.5 text-sm font-bold transition disabled:opacity-40',
                    target === t
                      ? 'border-brand-600 bg-brand-600 text-white shadow-sm'
                      : 'border-slate-300 bg-white text-slate-700 hover:border-brand-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200',
                  ].join(' ')}
                >
                  {LABEL_BY_MIME[t]}
                </button>
              );
            })}
          </div>
          {!webpSupported && <p className="mt-2 text-xs text-amber-600">Tu navegador no permite exportar a WebP.</p>}
        </fieldset>

        <div className={isLossy ? '' : 'opacity-50'}>
          <label htmlFor="conv-quality" className="label flex items-center justify-between">
            <span>Calidad</span>
            <span className="text-xs font-bold text-brand-700 dark:text-brand-300">{isLossy ? `${quality}%` : 'Sin pérdida'}</span>
          </label>
          <input
            id="conv-quality"
            type="range"
            min={40}
            max={100}
            step={5}
            value={quality}
            disabled={!isLossy || running}
            onChange={(e) => setQuality(Number(e.target.value))}
            className="w-full"
          />
        </div>

        <div className={target === 'image/jpeg' ? '' : 'opacity-50'}>
          <label htmlFor="conv-bg" className="label">
            Fondo para transparencias (JPG)
          </label>
          <div className="flex items-center gap-2">
            <input
              id="conv-bg"
              type="color"
              value={background}
              disabled={target !== 'image/jpeg' || running}
              onChange={(e) => setBackground(e.target.value)}
              className="h-10 w-14 cursor-pointer rounded-lg border border-slate-300 bg-white p-1 dark:border-slate-700 dark:bg-slate-900"
            />
            <span className="font-mono text-sm text-slate-500">{background.toUpperCase()}</span>
          </div>
        </div>
      </div>

      <DropZone
        onFiles={addFiles}
        accept="image/jpeg,image/png,image/webp"
        title={items.length ? 'Añadir más imágenes' : 'Arrastra tus imágenes aquí'}
        hint="PNG, JPG o WebP · conversión en lote de hasta 50 imágenes"
        compact={items.length > 0}
        disabled={running}
      />

      {notice && <Notice text={notice} onClose={() => setNotice(null)} />}

      {items.length > 0 && (
        <>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Imágenes en cola">
            {items.map((it) => (
              <li key={it.id} className="card flex items-center gap-3 p-3">
                <img src={it.thumbUrl} alt="" className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-700" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100" title={it.file.name}>
                    {it.file.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {formatBytes(it.file.size)}
                    {it.status === 'done' && it.result && (
                      <>
                        {' → '}
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          {LABEL_BY_MIME[it.convertedTo!]} · {formatBytes(it.result.size)}
                        </span>
                      </>
                    )}
                    {it.status === 'processing' && <span className="ml-1 text-brand-600">Convirtiendo…</span>}
                    {it.status === 'error' && <span className="ml-1 text-red-600">{it.error}</span>}
                  </p>
                </div>
                {it.status === 'processing' ? (
                  <Spinner />
                ) : it.status === 'done' && it.result ? (
                  <button
                    type="button"
                    className="btn-success shrink-0 px-3 py-2"
                    onClick={() => downloadBlob(it.result!, it.resultName!)}
                    aria-label={`Descargar ${it.resultName}`}
                  >
                    <DownloadIcon />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => removeItem(it.id)}
                    disabled={running}
                    className="shrink-0 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800"
                    aria-label={`Quitar ${it.file.name}`}
                  >
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                      <path d="M6 6l12 12M18 6 6 18" />
                    </svg>
                  </button>
                )}
              </li>
            ))}
          </ul>

          <div className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <p className="text-sm text-slate-600 dark:text-slate-400" aria-live="polite">
              {running ? (
                <span className="inline-flex items-center gap-2">
                  <Spinner /> Convirtiendo {done.length + 1} de {items.length}…
                </span>
              ) : done.length === items.length ? (
                <>
                  ✅ {done.length} imagen(es) convertida(s) a <strong>{LABEL_BY_MIME[target]}</strong>
                </>
              ) : (
                <>
                  {items.length} imagen(es) en cola → <strong>{LABEL_BY_MIME[target]}</strong>
                </>
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-ghost" onClick={clearAll} disabled={running}>
                Limpiar
              </button>
              {pendingCount > 0 && (
                <button type="button" className="btn-primary" onClick={convertAll} disabled={running}>
                  {running ? <Spinner /> : null}
                  Convertir {pendingCount > 1 ? `${pendingCount} imágenes` : 'imagen'} a {LABEL_BY_MIME[target]}
                </button>
              )}
              {done.length > 0 && (
                <button
                  type="button"
                  className="btn-success"
                  disabled={running}
                  onClick={() => downloadMany(done.map((i) => ({ blob: i.result!, name: i.resultName! })))}
                >
                  <DownloadIcon /> Descargar {done.length > 1 ? `todas (${done.length})` : ''}
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
