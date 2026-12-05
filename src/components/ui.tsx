import type { ComponentChildren } from 'preact';

export function PageHeader(props: { title: string; subtitle?: string; onBack?: () => void; right?: ComponentChildren }) {
  return (
    <header class="page-header">
      {props.onBack && (
        <button class="icon-btn" onClick={props.onBack} aria-label="Zurück">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
      )}
      <div class="page-header-text">
        <h1>{props.title}</h1>
        {props.subtitle && <p class="muted">{props.subtitle}</p>}
      </div>
      {props.right}
    </header>
  );
}

export interface SegOption<T> { value: T; label: ComponentChildren; }

export function Segmented<T extends string | number>(props: {
  label?: string; options: SegOption<T>[]; value: T; onChange: (v: T) => void;
  /** Lay the options out as a grid with this many columns (for many options on a phone). */
  columns?: number;
}) {
  return (
    <div class="field">
      {props.label && <div class="field-label">{props.label}</div>}
      <div
        class={`segmented${props.columns ? ' grid' : ''}`}
        role="radiogroup"
        aria-label={props.label}
        style={props.columns ? { gridTemplateColumns: `repeat(${props.columns}, 1fr)` } : undefined}
      >
        {props.options.map((o) => (
          <button
            key={String(o.value)}
            role="radio"
            aria-checked={o.value === props.value}
            class={o.value === props.value ? 'active' : ''}
            onClick={() => props.onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Toggle(props: { label: ComponentChildren; hint?: ComponentChildren; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button class={`toggle ${props.checked ? 'on' : ''}`} role="switch" aria-checked={props.checked} onClick={() => props.onChange(!props.checked)}>
      <span class="toggle-text">
        <span>{props.label}</span>
        {props.hint && <span class="toggle-hint">{props.hint}</span>}
      </span>
      <span class="switch" aria-hidden="true"><span /></span>
    </button>
  );
}

export function Section(props: { title?: string; children: ComponentChildren }) {
  return (
    <section class="section">
      {props.title && <h2 class="section-title">{props.title}</h2>}
      <div class="card">{props.children}</div>
    </section>
  );
}

export function Loading() {
  return <p class="muted center pad">Lädt …</p>;
}

export function ErrorBox(props: { error: Error }) {
  return <p class="error-box">Fehler: {props.error.message}</p>;
}
