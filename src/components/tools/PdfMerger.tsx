import { useCallback, useRef, useState } from 'react';
import DropZone from './DropZone';
import { DownloadIcon, Notice, Spinner } from './ImageCompressor';
import { downloadBlob, formatBytes, uid } from '../../lib/utils';

interface PdfItem {
  id: string;
  file: File;
  pages?: number;
  error?: string;
  loading: boolean;
}

interface MergeResult {
  blob: Blob;
  pages: number;
}

const MAX_FILES = 60;

/** Carga pdf-lib solo cuando hace falta (mantiene la página ligera). */
const loadPdfLib = () => import('pdf-lib');

function isPdf(file: File) {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

function describeError(err: unknown): string {
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err);
  if (/encrypt/i.test(msg)) return 'PDF protegido con contraseña';
  return 'Archivo PDF dañado o no válido';
}

export default function PdfMerger() {
  const [items, setItems] = useState<PdfItem[]>([]);
  const [merging, setMerging] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<MergeResult | null>(null);
  const [fileName, setFileName] = useState('documento-unido');
  const [notice, setNotice] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const countRef = useRef(0);
  countRef.current = items.length;

  const addFiles = useCallback(async (files: File[]) => {
    const pdfs = files.filter(isPdf);
    const rejected = files.length - pdfs.length;
    const room = MAX_FILES - countRef.current;
    const accepted = pdfs.slice(0, Math.max(0, room));
    const msgs: string[] = [];
    if (rejected) msgs.push(`${rejected} archivo(s) ignorado(s): solo se admiten PDF.`);
    if (pdfs.length > accepted.length) msgs.push(`Máximo ${MAX_FILES} archivos.`);
    setNotice(msgs.length ? msgs.join(' ') : null);
    if (!accepted.length) return;

    const newItems: PdfItem[] = accepted.map((file) => ({ id: uid(), file, loading: true }));
    setItems((prev) => [...prev, ...newItems]);
    setResult(null);

    // Contar páginas de cada PDF (y validar que se puede leer)
    const { PDFDocument } = await loadPdfLib();
    for (const it of newItems) {
      try {
        const doc = await PDFDocument.load(await it.file.arrayBuffer(), { updateMetadata: false });
        const pages = doc.getPageCount();
        setItems((prev) => prev.map((p) => (p.id === it.id ? { ...p, pages, loading: false } : p)));
      } catch (err) {
        console.error(err);
        setItems((prev) => prev.map((p) => (p.id === it.id ? { ...p, error: describeError(err), loading: false } : p)));
      }
    }
  }, []);

  const move = (index: number, dir: -1 | 1) => {
    setItems((prev) => {
      const next = [...prev];
      const target = index + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setResult(null);
  };

  const moveTo = (fromId: string, toId: string) => {
    if (fromId === toId) return;
    setItems((prev) => {
      const from = prev.findIndex((p) => p.id === fromId);
      const to = prev.findIndex((p) => p.id === toId);
      if (from < 0 || to < 0) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
    setResult(null);
  };

  const remove = (id: string) => {
    setItems((prev) => prev.filter((p) => p.id !== id));
    setResult(null);
  };

  const sortByName = () => {
    setItems((prev) => [...prev].sort((a, b) => a.file.name.localeCompare(b.file.name, 'es', { numeric: true })));
    setResult(null);
  };

  const valid = items.filter((i) => !i.error && !i.loading);
  const totalPages = valid.reduce((a, i) => a + (i.pages ?? 0), 0);
  const anyLoading = items.some((i) => i.loading);

  const merge = async () => {
    if (valid.length < 2) return;
    setMerging(true);
    setProgress(0);
    setResult(null);
    try {
      const { PDFDocument } = await loadPdfLib();
      const merged = await PDFDocument.create();
      for (let i = 0; i < valid.length; i++) {
        const src = await PDFDocument.load(await valid[i].file.arrayBuffer());
        const pages = await merged.copyPages(src, src.getPageIndices());
        pages.forEach((p) => merged.addPage(p));
        setProgress(Math.round(((i + 1) / valid.length) * 100));
        await new Promise((r) => setTimeout(r, 0));
      }
      merged.setProducer('MicroHerramientas');
      merged.setCreator('MicroHerramientas — Unir PDF');
      const bytes = await merged.save({ useObjectStreams: true });
      setResult({ blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }), pages: merged.getPageCount() });
    } catch (err) {
      console.error(err);
      setNotice('Ocurrió un error al unir los PDF. Revisa que ninguno esté protegido o dañado.');
    } finally {
      setMerging(false);
    }
  };

  const safeName = (fileName.trim() || 'documento-unido').replace(/[\\/:*?"<>|]+/g, '-').replace(/\.pdf$/i, '');

  return (
    <div className="space-y-6">
      <DropZone
        onFiles={addFiles}
        accept="application/pdf,.pdf"
        title={items.length ? 'Añadir más PDF' : 'Arrastra tus archivos PDF aquí'}
        hint="Selecciona 2 o más PDF · después podrás ordenarlos"
        compact={items.length > 0}
        disabled={merging}
        icon={
          <svg className={items.length ? 'h-5 w-5' : 'h-7 w-7'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
            <path d="M14 3v5h5M12 11v6M9 14h6" />
          </svg>
        }
      />

      {notice && <Notice text={notice} onClose={() => setNotice(null)} />}

      {items.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              <strong className="text-slate-900 dark:text-white">{items.length}</strong> archivo(s) ·{' '}
              <strong className="text-slate-900 dark:text-white">{totalPages}</strong> página(s). Arrastra o usa las flechas para
              reordenar.
            </p>
            <button type="button" className="btn-ghost px-3 py-2 text-xs" onClick={sortByName} disabled={merging}>
              Ordenar por nombre (A→Z)
            </button>
          </div>

          <ol className="space-y-2" aria-label="Orden de los PDF">
            {items.map((it, index) => (
              <li
                key={it.id}
                draggable={!merging}
                onDragStart={(e) => {
                  setDragId(it.id);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', it.id);
                }}
                onDragOver={(e) => {
                  if (!dragId) return;
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onDrop={(e) => {
                  if (!dragId) return;
                  e.preventDefault();
                  e.stopPropagation();
                  moveTo(dragId, it.id);
                  setDragId(null);
                }}
                onDragEnd={() => setDragId(null)}
                className={[
                  'card flex items-center gap-3 p-3 transition',
                  dragId === it.id ? 'opacity-40' : '',
                  it.error ? 'border-red-300 dark:border-red-500/40' : '',
                ].join(' ')}
              >
                <span className="hidden cursor-grab text-slate-400 sm:block" aria-hidden="true" title="Arrastrar">
                  <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                    <circle cx="9" cy="6" r="1.5" />
                    <circle cx="15" cy="6" r="1.5" />
                    <circle cx="9" cy="12" r="1.5" />
                    <circle cx="15" cy="12" r="1.5" />
                    <circle cx="9" cy="18" r="1.5" />
                    <circle cx="15" cy="18" r="1.5" />
                  </svg>
                </span>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-xs font-black text-red-600 dark:bg-red-500/10 dark:text-red-400">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100" title={it.file.name}>
                    {it.file.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {formatBytes(it.file.size)}
                    {it.loading && <span className="ml-1.5">· leyendo…</span>}
                    {it.pages !== undefined && ` · ${it.pages} página${it.pages === 1 ? '' : 's'}`}
                    {it.error && <span className="ml-1.5 font-medium text-red-600">· {it.error} (se omitirá)</span>}
                  </p>
                </div>
                <div className="flex shrink-0 items-center">
                  <IconBtn label="Subir" onClick={() => move(index, -1)} disabled={index === 0 || merging}>
                    <path d="m6 15 6-6 6 6" />
                  </IconBtn>
                  <IconBtn label="Bajar" onClick={() => move(index, 1)} disabled={index === items.length - 1 || merging}>
                    <path d="m6 9 6 6 6-6" />
                  </IconBtn>
                  <IconBtn label={`Quitar ${it.file.name}`} onClick={() => remove(it.id)} disabled={merging} danger>
                    <path d="M6 6l12 12M18 6 6 18" />
                  </IconBtn>
                </div>
              </li>
            ))}
          </ol>

          <div className="card space-y-4 p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label htmlFor="pdf-name" className="label">
                  Nombre del archivo final
                </label>
                <div className="flex items-center">
                  <input
                    id="pdf-name"
                    className="input rounded-r-none"
                    value={fileName}
                    onChange={(e) => setFileName(e.target.value)}
                    maxLength={80}
                  />
                  <span className="rounded-r-xl border border-l-0 border-slate-300 bg-slate-100 px-3 py-2.5 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800">
                    .pdf
                  </span>
                </div>
              </div>
              <div className="flex gap-2">
                <button type="button" className="btn-ghost" onClick={() => { setItems([]); setResult(null); setNotice(null); }} disabled={merging}>
                  Limpiar
                </button>
                <button type="button" className="btn-primary" onClick={merge} disabled={merging || anyLoading || valid.length < 2}>
                  {merging ? <Spinner /> : null}
                  {merging ? `Uniendo… ${progress}%` : `Unir ${valid.length} PDF`}
                </button>
              </div>
            </div>

            {valid.length < 2 && !anyLoading && (
              <p className="text-sm text-slate-500 dark:text-slate-400">Añade al menos 2 PDF válidos para poder unirlos.</p>
            )}

            {merging && (
              <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full bg-brand-600 transition-all" style={{ width: `${progress}%` }} />
              </div>
            )}

            {result && (
              <div className="flex flex-col items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-emerald-500/30 dark:bg-emerald-500/10">
                <div aria-live="polite">
                  <p className="font-semibold text-emerald-800 dark:text-emerald-300">¡PDF unido con éxito!</p>
                  <p className="text-sm text-emerald-700 dark:text-emerald-400">
                    {safeName}.pdf · {result.pages} páginas · {formatBytes(result.blob.size)}
                  </p>
                </div>
                <button type="button" className="btn-success w-full sm:w-auto" onClick={() => downloadBlob(result.blob, `${safeName}.pdf`)}>
                  <DownloadIcon /> Descargar PDF
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function IconBtn({
  label,
  onClick,
  disabled,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={[
        'rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent dark:hover:bg-slate-800',
        danger ? 'hover:text-red-600' : 'hover:text-brand-600',
      ].join(' ')}
    >
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}
