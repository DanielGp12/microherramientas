import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { DownloadIcon } from './ImageCompressor';
import { downloadBlob } from '../../lib/utils';

type Mode = 'url' | 'text';
type ECL = 'L' | 'M' | 'Q' | 'H';

const ECL_LABELS: Record<ECL, string> = {
  L: 'Baja (7%)',
  M: 'Media (15%)',
  Q: 'Alta (25%)',
  H: 'Máxima (30%)',
};

const PRESETS = [
  { fg: '#0f172a', bg: '#ffffff' },
  { fg: '#4338ca', bg: '#eef2ff' },
  { fg: '#047857', bg: '#ecfdf5' },
  { fg: '#be123c', bg: '#fff1f2' },
  { fg: '#ffffff', bg: '#0f172a' },
];

function normalizeUrl(raw: string): string {
  const v = raw.trim();
  if (!v) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return v; // ya tiene esquema (https:, mailto:, tel:…)
  return `https://${v}`;
}

/** Contraste aproximado para avisar de QR difíciles de leer */
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

export default function QrGenerator() {
  const [mode, setMode] = useState<Mode>('url');
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [fg, setFg] = useState('#0f172a');
  const [bg, setBg] = useState('#ffffff');
  const [size, setSize] = useState(512);
  const [margin, setMargin] = useState(2);
  const [ecl, setEcl] = useState<ECL>('M');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const value = useMemo(() => (mode === 'url' ? normalizeUrl(url) : text), [mode, url, text]);
  const options = useMemo(
    () => ({ errorCorrectionLevel: ecl, margin, color: { dark: fg, light: bg } }) as const,
    [ecl, margin, fg, bg],
  );
  const lowContrast = contrast(fg, bg) < 3;
  const inverted = luminance(fg) > luminance(bg);

  // Vista previa en vivo
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!value) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      setError(null);
      return;
    }
    QRCode.toCanvas(canvas, value, { ...options, width: 320 }, (err) => {
      // qrcode fija un ancho en píxeles inline: lo hacemos fluido para móviles
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      setError(err ? 'El contenido es demasiado largo para un código QR. Acórtalo o reduce la corrección de errores.' : null);
    });
  }, [value, options]);

  const downloadPng = async () => {
    if (!value || error) return;
    const dataUrl = await QRCode.toDataURL(value, { ...options, width: size, type: 'image/png' });
    const blob = await (await fetch(dataUrl)).blob();
    downloadBlob(blob, `codigo-qr-${size}px.png`);
  };

  const downloadSvg = async () => {
    if (!value || error) return;
    const svg = await QRCode.toString(value, { ...options, type: 'svg', width: size });
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'codigo-qr.svg');
  };

  const canCopy = typeof window !== 'undefined' && 'ClipboardItem' in window && !!navigator.clipboard?.write;
  const copyImage = async () => {
    if (!value || error) return;
    try {
      const dataUrl = await QRCode.toDataURL(value, { ...options, width: size });
      const blob = await (await fetch(dataUrl)).blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const ready = !!value && !error;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      {/* Panel de configuración */}
      <div className="card space-y-6 p-4 sm:p-6">
        <div>
          <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800" role="tablist" aria-label="Tipo de contenido">
            {(['url', 'text'] as Mode[]).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => setMode(m)}
                className={[
                  'rounded-lg px-4 py-2 text-sm font-semibold transition',
                  mode === m
                    ? 'bg-white text-brand-700 shadow-sm dark:bg-slate-950 dark:text-brand-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
                ].join(' ')}
              >
                {m === 'url' ? 'Enlace (URL)' : 'Texto'}
              </button>
            ))}
          </div>
        </div>

        {mode === 'url' ? (
          <div>
            <label htmlFor="qr-url" className="label">
              Dirección web
            </label>
            <input
              id="qr-url"
              type="url"
              inputMode="url"
              autoComplete="url"
              className="input"
              placeholder="https://tusitio.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
            {url && !/^[a-z][a-z0-9+.-]*:/i.test(url.trim()) && (
              <p className="mt-1.5 text-xs text-slate-500">Se añadirá automáticamente https:// al inicio.</p>
            )}
          </div>
        ) : (
          <div>
            <label htmlFor="qr-text" className="label flex justify-between">
              <span>Texto</span>
              <span className="text-xs font-normal text-slate-400">{text.length} caracteres</span>
            </label>
            <textarea
              id="qr-text"
              rows={4}
              className="input resize-y"
              placeholder="Escribe cualquier texto, número de teléfono, nota…"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
        )}

        <div>
          <p className="label">Colores</p>
          <div className="flex flex-wrap items-center gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.fg + p.bg}
                type="button"
                onClick={() => {
                  setFg(p.fg);
                  setBg(p.bg);
                }}
                className={[
                  'flex h-9 w-9 items-center justify-center rounded-lg border-2 transition',
                  fg === p.fg && bg === p.bg ? 'border-brand-600 ring-2 ring-brand-500/30' : 'border-slate-200 dark:border-slate-700',
                ].join(' ')}
                style={{ background: p.bg }}
                aria-label={`Combinación ${p.fg} sobre ${p.bg}`}
              >
                <span className="h-4 w-4 rounded" style={{ background: p.fg }} />
              </button>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <ColorField id="qr-fg" label="Color del código" value={fg} onChange={setFg} />
            <ColorField id="qr-bg" label="Color de fondo" value={bg} onChange={setBg} />
          </div>
          {(lowContrast || inverted) && (
            <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
              ⚠️ {lowContrast ? 'Poco contraste entre colores: ' : 'Código claro sobre fondo oscuro: '}
              algunos lectores podrían no reconocerlo. Prueba a escanearlo antes de imprimir.
            </p>
          )}
        </div>

        <div className="grid gap-5 sm:grid-cols-3">
          <div>
            <label htmlFor="qr-size" className="label flex justify-between">
              <span>Tamaño PNG</span>
              <span className="text-xs font-bold text-brand-700 dark:text-brand-300">{size}px</span>
            </label>
            <input id="qr-size" type="range" min={128} max={2048} step={64} value={size} onChange={(e) => setSize(Number(e.target.value))} className="w-full" />
          </div>
          <div>
            <label htmlFor="qr-margin" className="label flex justify-between">
              <span>Margen</span>
              <span className="text-xs font-bold text-brand-700 dark:text-brand-300">{margin}</span>
            </label>
            <input id="qr-margin" type="range" min={0} max={8} step={1} value={margin} onChange={(e) => setMargin(Number(e.target.value))} className="w-full" />
          </div>
          <div>
            <label htmlFor="qr-ecl" className="label">
              Corrección de errores
            </label>
            <select id="qr-ecl" className="input" value={ecl} onChange={(e) => setEcl(e.target.value as ECL)}>
              {(Object.keys(ECL_LABELS) as ECL[]).map((k) => (
                <option key={k} value={k}>
                  {ECL_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Vista previa y descargas */}
      <div className="card flex flex-col items-center gap-5 p-4 sm:p-6 lg:sticky lg:top-24 lg:self-start">
        <p className="self-start text-sm font-semibold text-slate-700 dark:text-slate-200">Vista previa</p>
        <div
          className="relative flex aspect-square w-full max-w-[320px] items-center justify-center overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700"
          style={{ background: ready ? bg : undefined }}
        >
          <canvas
            ref={canvasRef}
            className={ready ? 'h-full w-full' : 'hidden'}
            role="img"
            aria-label={ready ? `Código QR para: ${value}` : undefined}
          />
          {!ready && (
            <div className="flex flex-col items-center gap-2 p-6 text-center text-sm text-slate-400">
              <svg className="h-12 w-12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
                <path d="M14 14h3v3h-3zM20 14v.01M17 20h4v-3M14 20v.01" />
              </svg>
              {error ?? (mode === 'url' ? 'Escribe una URL para generar tu código QR' : 'Escribe un texto para generar tu código QR')}
            </div>
          )}
        </div>

        <div className="grid w-full grid-cols-2 gap-2">
          <button type="button" className="btn-success" onClick={downloadPng} disabled={!ready}>
            <DownloadIcon /> PNG
          </button>
          <button type="button" className="btn-primary" onClick={downloadSvg} disabled={!ready}>
            <DownloadIcon /> SVG
          </button>
          {canCopy && (
            <button type="button" className="btn-ghost col-span-2" onClick={copyImage} disabled={!ready}>
              {copied ? '¡Copiado al portapapeles!' : 'Copiar imagen'}
            </button>
          )}
        </div>
        <p className="text-center text-xs text-slate-500 dark:text-slate-400">
          SVG es ideal para imprimir: se escala sin perder nitidez.
        </p>
      </div>
    </div>
  );
}

function ColorField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
        {label}
      </label>
      <div className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white p-1.5 dark:border-slate-700 dark:bg-slate-950">
        <input
          id={id}
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 w-10 cursor-pointer rounded-md border-0 bg-transparent p-0"
        />
        <span className="font-mono text-xs text-slate-600 uppercase dark:text-slate-300">{value}</span>
      </div>
    </div>
  );
}
