import { useMemo, useState } from 'preact/hooks';
import { ScopePicker } from '../../components/ScopePicker';
import { PageHeader, Segmented, Toggle } from '../../components/ui';
import { effectiveStage, SKILL_LABEL, type Skill } from '../../services/progress';
import type { SkillMaps } from '../../lib/useSkillProgress';
import { setSetting, useSettings } from '../../services/settings';
import type { Progress } from '../../types';
import { BLOCK_SIZE, chapterOpts, ROUND_SIZES, shownSkill, type CardKind, type CardMode, type CardOrder, type CardsConfig, type CardSource, type RoundSize } from './config';
import { blockCount, frequencyBlock, isJoyo, selectCards, sourceItems, type CardItem } from './deck';

/** Official number of Jōyō kanji (2010 list). */
const JOYO_TOTAL = 2136;

interface Props {
  kind: CardKind;
  items: CardItem[];
  levels: number[];
  progress: SkillMaps;
  initial: CardsConfig;
  onStart: (c: CardsConfig) => void;
  onBack: () => void;
}

export function Setup({ kind, items, levels, progress: maps, initial, onStart, onBack }: Props) {
  const [c, setC] = useState(initial);
  const skill = shownSkill(c);
  const progress = maps[skill];
  const settings = useSettings();
  const set = (patch: Partial<CardsConfig>) => setC({ ...c, ...patch });
  const selected = useMemo(() => selectCards(items, c, kind), [items, c, kind]);
  const joyoCount = useMemo(() => (kind === 'kanji' ? items.filter(isJoyo).length : 0), [items, kind]);

  const now = Date.now();
  let learned = 0;
  let learning = 0;
  for (const it of selected) {
    const p = progress.get(it.id);
    if (!p?.seen) continue;
    if (effectiveStage(p, now) >= 2) learned++; else learning++;
  }
  const what = kind === 'kanji' ? 'Kanji' : 'Wörter';

  return (
    <div class="ks-setup">
      <PageHeader title="Lernkarten" subtitle={`${what} kennenlernen und wiederholen – in deinem Tempo.`} onBack={onBack} />

      <div class="card stack">
        <div>
          <Segmented<CardMode>
            label="Art"
            options={[{ value: 'browse', label: 'Durchblättern' }, { value: 'review', label: 'Wiederholen' }]}
            value={c.mode}
            onChange={(mode) => set({ mode })}
          />
          <p class="small muted fc-mode-hint">
            {c.mode === 'browse'
              ? 'Karten in Ruhe ansehen und aufdecken – ohne Bewertung, zählt nicht für den Dex.'
              : 'Erst überlegen, dann aufdecken und selbst einschätzen: „Gewusst“ oder „Nochmal“. Zählt für den Dex.'}
          </p>
        </div>
        {c.mode === 'review' && (
          <div>
            <Segmented<Skill>
              label="Abfragen"
              options={[{ value: 'meaning', label: 'Bedeutung' }, { value: 'reading', label: 'Lesung' }]}
              value={c.skill}
              onChange={(s) => set({ skill: s })}
            />
            <p class="small muted fc-mode-hint">
              {c.skill === 'meaning'
                ? `Weißt du, was ${kind === 'kanji' ? 'das Kanji' : 'das Wort'} bedeutet? Zählt für die Bedeutung im Dex.`
                : kind === 'kanji'
                  ? 'Weißt du, wie das Kanji gelesen wird (On/Kun)? Zählt für die Lesung im Dex.'
                  : 'Weißt du, wie das Wort ausgesprochen wird? Nur Wörter mit Kanji – zählt für die Lesung im Dex.'}
            </p>
          </div>
        )}
      </div>

      <div class="card stack">
        <Segmented<CardSource>
          label="Auswahl"
          options={[
            ...(c.custom ? [{ value: 'custom' as const, label: 'Auswahl' }] : []),
            { value: 'chapter', label: 'Kapitel' },
            { value: 'levels', label: 'Level' },
            ...(kind === 'kanji' ? [{ value: 'joyo' as const, label: 'Jōyō' }, { value: 'all' as const, label: 'Alle' }] : []),
          ]}
          value={c.source}
          onChange={(source) => set({ source })}
        />
        {c.source === 'chapter' && (
          <ScopePicker words={items} chapterOpts={chapterOpts(kind)} levels={levels} progress={progress} value={c.scope} onChange={(scope) => set({ scope })} />
        )}
        {c.source === 'levels' && (
          <LevelChips items={items} levels={levels} progress={progress} value={c.levels} onChange={(l) => set({ levels: l })} />
        )}
        {c.source === 'custom' && c.custom && (
          <p class="small">Aus {c.custom.from ?? 'der Kanji-Übersicht'}: <strong>{c.custom.label}</strong> ({c.custom.ids.length} {kind === 'kanji' ? 'Kanji' : 'Wörter'}).</p>
        )}
        {c.source === 'all' && <p class="small">Alle Kanji in kotodex: N5–N1 und die Jōyō-Kanji ohne JLPT-Level.</p>}
        {c.source === 'joyo' && (
          <p class="small">
            Die {JOYO_TOTAL} Jōyō-Kanji sind die amtlichen Kanji für den Alltag (Schule, Zeitung)
            {joyoCount < JOYO_TOTAL ? ` – ${joyoCount} davon sind in kotodex.` : ' – alle sind in kotodex, auch die ohne JLPT-Level.'}
          </p>
        )}
        {(c.source === 'joyo' || c.source === 'all') && (
          <BlockPicker items={sourceItems(items, c.source)} progress={progress} value={c.block} onChange={(block) => set({ block })} />
        )}
      </div>

      <div class="card stack">
        {c.mode === 'browse' ? (
          <>
            <Segmented<CardOrder>
              label="Reihenfolge"
              options={[
                ...(kind === 'kanji' ? [{ value: 'freq' as const, label: 'Häufigkeit' }, { value: 'strokes' as const, label: 'Striche' }] : []),
                { value: 'chapter', label: 'Kapitel' },
                { value: 'shuffle', label: 'Gemischt' },
              ]}
              value={c.order}
              onChange={(order) => set({ order })}
            />
            <Toggle
              label="Alles gleich aufdecken"
              hint={kind === 'kanji' ? 'Bedeutung, Lesung und Beispielwörter sofort zeigen' : 'Bedeutung, Lesung und Kanji sofort zeigen'}
              checked={c.revealAll}
              onChange={(revealAll) => set({ revealAll })}
            />
          </>
        ) : (
          <Segmented<RoundSize>
            label="Karten pro Runde"
            options={ROUND_SIZES.map((n) => ({ value: n, label: n ? String(n) : 'Alle' }))}
            value={c.roundSize}
            onChange={(roundSize) => set({ roundSize })}
          />
        )}
      </div>

      <div class="ks-setup-info">
        <span><strong>{selected.length}</strong> Karten</span>
        <span><strong>{learned}</strong> gelernt · <strong>{learning}</strong> in Arbeit · {selected.length - learned - learning} neu{c.mode === 'review' ? ` (${SKILL_LABEL[skill]})` : ''}</span>
      </div>

      <button class="btn btn-primary btn-big" disabled={selected.length === 0} onClick={() => onStart(c)}>Start</button>

      <div class="card">
        <Toggle label="Sounds" checked={settings.sound} onChange={(v) => setSetting('sound', v)} />
      </div>

      <details class="howto">
        <summary>So funktioniert's</summary>
        <ul class="plain-list small">
          <li>
            Vorne steht nur {kind === 'kanji' ? 'das Kanji' : 'das Wort'}. Bedeutung, Lesung und {kind === 'kanji' ? 'Beispielwörter' : 'die Kanji im Wort'} einzeln
            antippen – oder auf die Karte tippen, dann ist alles offen.
          </li>
          <li><strong>Durchblättern</strong> zum Kennenlernen: mit ‹ / › oder Wischen. Zählt nicht für den Dex.</li>
          <li>
            <strong>Wiederholen</strong>: „Gewusst“ zählt wie eine richtige Antwort im Quiz, „Nochmal“ wie eine falsche – die Karte kommt dann
            ein paar Karten später noch einmal.
          </li>
          <li>Kein Tagesplan: Wiederholen nimmt immer die dringendsten Karten zuerst – viele Fehler, niedrige Stufe, lange nicht gesehen.</li>
          <li>
            Bedeutung und Lesung haben im Dex je eine eigene Stufe. Beim Wiederholen wählst du vorher, was du abfragst – die Runde nimmt
            die dringendsten Karten genau dieser Fähigkeit.
          </li>
          {kind === 'kanji' && <li>Häufigkeit = Rang in japanischen Zeitungen (KANJIDIC2). Kapitel = dieselben 20er-Kapitel wie im Kanji-Quiz.</li>}
          <li>🔊 an Lesungen und Beispielwörtern, wenn eine japanische Stimme installiert ist (siehe Info-Seite).</li>
          <li>Am PC: Leertaste = aufdecken / weiter, ← → = blättern, 1 / 2 = Nochmal / Gewusst.</li>
        </ul>
      </details>
    </div>
  );
}

/** Frequency blocks of 20 (1 = the most frequent), like chapters – so "Jōyō" or "Alle" is not one endless stack. */
function BlockPicker(props: { items: CardItem[]; progress: Map<string, Progress>; value: number | 'all'; onChange: (b: number | 'all') => void }) {
  const { items, progress, value, onChange } = props;
  const now = Date.now();
  const learned = (list: CardItem[]) => list.filter((it) => effectiveStage(progress.get(it.id), now) >= 2).length;
  const blocks = useMemo(() => Array.from({ length: blockCount(items.length) }, (_, i) => frequencyBlock(items, i + 1)), [items]);
  return (
    <div class="field">
      <div class="field-label">Häufigkeits-Block (je {BLOCK_SIZE}, die häufigsten zuerst)</div>
      <div class="chapter-grid" role="radiogroup" aria-label="Häufigkeits-Block">
        <button role="radio" aria-checked={value === 'all'} class={`chapter all ${value === 'all' ? 'active' : ''}`} onClick={() => onChange('all')}>
          <strong>Alle</strong>
          <span>{learned(items)} / {items.length}</span>
        </button>
        {blocks.map((list, i) => {
          const done = learned(list);
          return (
            <button
              key={i}
              role="radio"
              aria-checked={value === i + 1}
              aria-label={`Block ${i + 1}: Platz ${i * BLOCK_SIZE + 1} bis ${i * BLOCK_SIZE + list.length}, ${done} von ${list.length} gelernt`}
              class={`chapter ${value === i + 1 ? 'active' : ''} ${done === list.length ? 'complete' : ''}`}
              onClick={() => onChange(i + 1)}
            >
              <strong>{i + 1}</strong>
              <span>{done}/{list.length}</span>
              <i style={{ transform: `scaleX(${done / list.length})` }} aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Multi-select of JLPT levels with "learned / total" per level (at least one stays selected). */
function LevelChips(props: { items: CardItem[]; levels: number[]; progress: Map<string, Progress>; value: number[]; onChange: (l: number[]) => void }) {
  const { items, levels, progress, value, onChange } = props;
  const now = Date.now();
  const toggle = (l: number) => {
    if (value.includes(l)) { if (value.length > 1) onChange(value.filter((x) => x !== l)); }
    else onChange([...value, l].sort((a, b) => b - a));
  };
  return (
    <div class="field">
      <div class="field-label">Level (mehrere möglich)</div>
      <div class="fc-levels" role="group" aria-label="Level">
        {levels.map((l) => {
          const list = items.filter((it) => it.jlpt === l);
          const done = list.filter((it) => effectiveStage(progress.get(it.id), now) >= 2).length;
          const on = value.includes(l);
          return (
            <button key={l} class={`chapter ${on ? 'active' : ''}`} aria-pressed={on} onClick={() => toggle(l)} aria-label={`N${l}: ${done} von ${list.length} gelernt`}>
              <strong>N{l}</strong>
              <span>{done}/{list.length}</span>
              <i style={{ transform: `scaleX(${list.length ? done / list.length : 0})` }} aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
