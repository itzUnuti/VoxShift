import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react';

const VARIANTS = {
  primary: 'bg-ink text-bg hover:bg-white',
  plain: 'border border-line bg-raised text-ink hover:border-ink-3',
  ghost: 'text-ink-2 hover:bg-raised hover:text-ink',
  danger: 'border border-bad/50 text-bad hover:bg-bad/10',
};

export function Button({ variant = 'plain', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS }) {
  return (
    <button type="button" {...props}
      className={`inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors disabled:opacity-40 ${VARIANTS[variant]} ${className}`} />
  );
}

export function Segmented<T extends string | number>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap rounded-lg border border-line p-0.5">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}
          className={`h-8 rounded-md px-3 text-[13px] transition-colors ${o.value === value ? 'bg-line text-ink' : 'text-ink-2 hover:text-ink'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, children, hint }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 py-1.5">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4 accent-target" />
      <span>{children}{hint && <span className="block text-[13px] text-ink-3">{hint}</span>}</span>
    </label>
  );
}

export function Select({ label, value, onChange, children, className = '' }: {
  label: string; value: string; onChange: (v: string) => void; children: ReactNode; className?: string;
}) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}
      className={`h-9 min-w-0 rounded-lg border border-line bg-raised px-2.5 text-[13px] text-ink hover:border-ink-3 ${className}`}>
      {children}
    </select>
  );
}

/** Two linked number fields for a lower and an upper bound. */
export function BandInput({ label, unit, value, onChange, min, max }: {
  label: string; unit: string; value: [number, number]; onChange: (v: [number, number]) => void; min: number; max: number;
}) {
  const field = (i: 0 | 1) => (
    <input type="number" aria-label={`${label} ${i ? 'max' : 'min'}`} min={min} max={max} key={value[i]} defaultValue={value[i]}
      onBlur={(e) => {
        const v = e.target.value === '' ? value[i] : Math.min(max, Math.max(min, Number(e.target.value)));
        const next: [number, number] = i ? [value[0], v] : [v, value[1]];
        if (v !== value[i] && next[0] < next[1]) onChange(next);
        else e.target.value = String(value[i]);
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      className="h-8 w-18 rounded-md border border-line bg-raised px-2 text-right text-[13px] text-ink" />
  );
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <span className="text-ink-2">{label}</span>
      <span className="flex items-center gap-1.5 text-ink-3">{field(0)}–{field(1)}<span className="w-7 text-[13px]">{unit}</span></span>
    </div>
  );
}

export function Panel({ title, value, children, className = '', hint }: {
  title: string; value?: ReactNode; children: ReactNode; className?: string; hint?: string;
}) {
  return (
    <section className={`flex min-h-0 min-w-0 flex-col bg-bg px-4 pt-3 pb-2 ${className}`}>
      <header className="mb-1 flex items-baseline justify-between gap-3">
        <h2 className="text-[13px] font-medium text-ink-2" title={hint}>{title}</h2>
        {value !== undefined && <div className="truncate text-[15px] font-medium">{value}</div>}
      </header>
      <div className="relative min-h-0 flex-1">{children}</div>
    </section>
  );
}

/** Legend dot. */
export const Key = ({ color }: { color: string }) => <span className="mr-1 ml-2.5 inline-block size-2 rounded-full" style={{ background: color }} />;

/** Asks for a second click before doing something that cannot be undone. */
export function ConfirmButton({ label, confirm, onConfirm, variant = 'ghost', className }: { label: string; confirm: string; onConfirm: () => void; variant?: 'ghost' | 'danger'; className?: string }) {
  const [armed, setArmed] = useState(false);
  return (
    <Button className={className} variant={armed ? 'danger' : variant} onBlur={() => setArmed(false)}
      onClick={() => { if (armed) onConfirm(); setArmed(!armed); }}>
      {armed ? confirm : label}
    </Button>
  );
}
