import { useCallback, useId, useRef, useState, type ReactNode } from 'react';

interface DropZoneProps {
  onFiles: (files: File[]) => void;
  accept: string;
  multiple?: boolean;
  title: string;
  hint?: string;
  icon?: ReactNode;
  disabled?: boolean;
  compact?: boolean;
}

/**
 * Zona de arrastrar y soltar accesible: admite clic, teclado (Enter/Espacio),
 * arrastrar archivos y pegar desde el portapapeles (Ctrl+V).
 */
export default function DropZone({
  onFiles,
  accept,
  multiple = true,
  title,
  hint,
  icon,
  disabled = false,
  compact = false,
}: DropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const dragCounter = useRef(0);
  const inputId = useId();

  const emit = useCallback(
    (list: FileList | File[] | null) => {
      if (!list || disabled) return;
      const files = Array.from(list);
      if (files.length) onFiles(multiple ? files : files.slice(0, 1));
    },
    [onFiles, multiple, disabled],
  );

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      aria-describedby={`${inputId}-hint`}
      onClick={() => !disabled && inputRef.current?.click()}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !disabled) {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      onPaste={(e) => emit(e.clipboardData?.files ?? null)}
      onDragEnter={(e) => {
        e.preventDefault();
        dragCounter.current++;
        setDragging(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        dragCounter.current = Math.max(0, dragCounter.current - 1);
        if (dragCounter.current === 0) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        dragCounter.current = 0;
        setDragging(false);
        emit(e.dataTransfer.files);
      }}
      className={[
        'group relative flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed text-center transition select-none',
        compact ? 'gap-2 px-4 py-6' : 'gap-3 px-6 py-12 sm:py-16',
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
        dragging
          ? 'scale-[1.01] border-brand-500 bg-brand-50 dark:bg-brand-500/10'
          : 'border-slate-300 bg-slate-50 hover:border-brand-400 hover:bg-brand-50/50 dark:border-slate-700 dark:bg-slate-900/50 dark:hover:border-brand-500 dark:hover:bg-brand-500/5',
      ].join(' ')}
    >
      <div
        className={[
          'flex items-center justify-center rounded-2xl bg-brand-100 text-brand-600 transition group-hover:scale-105 dark:bg-brand-500/15 dark:text-brand-400',
          compact ? 'h-10 w-10' : 'h-14 w-14',
        ].join(' ')}
      >
        {icon ?? (
          <svg className={compact ? 'h-5 w-5' : 'h-7 w-7'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 16V4m0 0-4 4m4-4 4 4" />
            <path d="M20 16v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2" />
          </svg>
        )}
      </div>
      <div>
        <p className={compact ? 'text-sm font-semibold text-slate-800 dark:text-slate-100' : 'text-base font-semibold text-slate-800 sm:text-lg dark:text-slate-100'}>
          {dragging ? 'Suelta los archivos aquí' : title}
        </p>
        <p id={`${inputId}-hint`} className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {hint ?? 'Arrastra y suelta, haz clic para elegir o pega con Ctrl+V'}
        </p>
      </div>
      {!compact && (
        <span className="btn-primary pointer-events-none mt-1">
          Seleccionar archivo{multiple ? 's' : ''}
        </span>
      )}
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        multiple={multiple}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          emit(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
}
