// "Zahlen & Zeit": read numbers, clock times and dates (type the reading in romaji) or hear them (type the digits).
import { useEffect, useMemo, useReducer, useRef, useState } from 'preact/hooks';
import { toHiragana, toRomaji } from 'wanakana';
import { useCanSpeak } from '../../components/Sheet';
import { Loading, PageHeader, Segmented, Toggle } from '../../components/ui';
import { db } from '../../db';
import { navigate } from '../../lib/router';
import { sfx, unlockAudio } from '../../lib/sound';
import { speak, unlockSpeech } from '../../lib/speech';
import { useLiveQuery } from '../../lib/useLiveQuery';
import { recordAnswer } from '../../services/progress';
import { createPicker } from '../../services/selection';
import { getValue, setSetting, setValue, useSettings } from '../../services/settings';
import type { Progress } from '../../types';
import { CloseButton } from '../kana/KanaBoard';
import { KIND_LABEL, makeNumTask, numItemId, parseValues, type NumKind, type NumTask } from './gen';

type Direction = 'read' | 'hear';
interface NumConfig { kinds: NumKind[]; direction: Direction; }
const DEFAULT_CONFIG: NumConfig = { kinds: ['small', 'time', 'date'], direction: 'read' };
const CONFIG_KEY = 'numbers.lastConfig';
const ALL: NumKind[] = ['small', 'medium', 'large', 'time', 'date'];

/** Romaji forms compared leniently: no apostrophes, "nn" = "n" (so "senichi" and "sen'ichi" both mean せんいち). */
const looseRomaji = (s: string) => s.toLowerCase().replace(/[\s'-]/g, '').replace(/nn/g, 'n');
export function readingMatches(input: string, readings: string[]): boolean {
  const kana = toHiragana(input.trim().toLowerCase());
  return readings.some((r) => toHiragana(r) === kana || looseRomaji(toRomaji(r)) === looseRomaji(input));
}

export function NumbersPage() {
  const [config, setConfig] = useState<NumConfig | null>(null);
  const [session, setSession] = useState<{ id: number; config: NumConfig } | null>(null);
  const rows = useLiveQuery(() => db.progress.where('type').equals('grammar').toArray(), [], [] as Progress[]);
  const progress = useMemo(() => new Map(rows.map((p) => [p.itemId, p])), [rows]);
  useEffect(() => { getValue<Partial<NumConfig>>(CONFIG_KEY, {}).then((c) => setConfig({ ...DEFAULT_CONFIG, ...c })); }, []);

  function start(c: NumConfig) {
    unlockAudio();
    unlockSpeech();
    setConfig(c);
    void setValue(CONFIG_KEY, c);
    setSession({ id: Date.now(), config: c });
  }
  if (session) return <Play key={session.id} config={session.config} progress={progress} onEnd={() => setSession(null)} />;
  if (!config) return <Loading />;
  return <Setup initial={config} onStart={start} />;
}

function Setup({ initial, onStart }: { initial: NumConfig; onStart: (c: NumConfig) => void }) {
  const [c, setC] = useState(initial);
  const canSpeak = useCanSpeak();
  const settings = useSettings();
  const direction: Direction = c.direction === 'hear' && !canSpeak ? 'read' : c.direction;
  const toggle = (k: NumKind) => setC({ ...c, kinds: c.kinds.includes(k) ? c.kinds.filter((x) => x !== k) : ALL.filter((x) => x === k || c.kinds.includes(x)) });
  return (
    <div class="ks-setup">
      <PageHeader title="Zahlen & Zeit" subtitle="Zahlen, Uhrzeiten und Daten lesen oder hören." onBack={() => navigate('/words')} />
      <div class="card stack">
        <div class="field">
          <div class="field-label">Was</div>
          <div class="chip-row cj-chips" role="group" aria-label="Was">
            {ALL.map((k) => <button key={k} class={`chip ${c.kinds.includes(k) ? 'active' : ''}`} aria-pressed={c.kinds.includes(k)} onClick={() => toggle(k)}>{KIND_LABEL[k]}</button>)}
          </div>
        </div>
        <Segmented<Direction>
          label="Richtung"
          options={[{ value: 'read', label: '12 → lesen' }, ...(canSpeak ? [{ value: 'hear' as const, label: '🔊 → 12' }] : [])]}
          value={direction}
          onChange={(d) => setC({ ...c, direction: d })}
        />
      </div>
      <button class="btn btn-primary btn-big" disabled={!c.kinds.length} onClick={() => onStart({ ...c, direction })}>Start</button>
      <div class="card"><Toggle label="Sounds" checked={settings.sound} onChange={(v) => setSetting('sound', v)} /></div>
      <details class="howto">
        <summary>So funktioniert's</summary>
        <ul class="plain-list small">
          <li>Lesen: Tippe die Lesung in Romaji (z. B. 300 → „sanbyaku“), dann Enter oder „Prüfen“. Gängige Varianten zählen: 4 = よん/し, 7 = なな/しち, halb = はん.</li>
          <li>Lautwechsel: さんびゃく, ろっぴゃく, はっぴゃく, さんぜん, はっせん; Minuten いっぷん, さんぷん, ろっぷん, じゅっぷん.</li>
          <li>Uhrzeit: よじ (4 Uhr), しちじ (7 Uhr), くじ (9 Uhr). Monate: しがつ, しちがつ, くがつ.</li>
          <li>Die Tage 1–10, 14, 20 und 24 haben eigene Lesungen (ついたち, ふつか … はつか) – sie kommen deshalb öfter dran.</li>
          <li>Hören: Tippe die Ziffern, bei Uhrzeit und Datum mit beliebigem Trenner (7:30, 3/14).</li>
        </ul>
      </details>
    </div>
  );
}

function Play({ config, progress, onEnd }: { config: NumConfig; progress: Map<string, Progress>; onEnd: () => void }) {
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const engine = useRef<{ picker: ReturnType<typeof createPicker<{ id: string; k: NumKind }>>; task: NumTask; answer: 'right' | 'wrong' | null; done: number; correct: number; streak: number; turn: number } | null>(null);
  if (!engine.current) {
    const picker = createPicker(config.kinds.map((k) => ({ id: numItemId(k), k })), progress, { avoidRecent: 0 });
    engine.current = { picker, task: makeNumTask(picker.next().k), answer: null, done: 0, correct: 0, streak: 0, turn: 0 };
  }
  const e = engine.current;
  const [input, setInput] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const hear = config.direction === 'hear';

  useEffect(() => { if (hear) void speak(e.task.readings[0]); }, [e.turn]);

  function check() {
    if (e.answer || !input.trim()) return;
    const ok = hear
      ? JSON.stringify(parseValues(input, e.task.kind)) === JSON.stringify(e.task.values)
      : readingMatches(input, e.task.readings);
    e.answer = ok ? 'right' : 'wrong';
    e.done++;
    if (ok) { e.correct++; e.streak++; sfx.correct(Math.min(e.streak, 20)); } else { e.streak = 0; sfx.wrong(); }
    recordAnswer({ itemId: numItemId(e.task.kind), type: 'grammar', correct: ok }).then((p) => e.picker.update(p)).catch((err) => console.error('[progress]', err));
    if (!hear) void speak(e.task.readings[0]);
    rerender(0);
  }

  function next() {
    e.task = makeNumTask(e.picker.next().k);
    e.answer = null;
    e.turn++;
    setInput('');
    rerender(0);
    field.current?.focus();
  }

  const preview = !hear && input ? toHiragana(input.toLowerCase(), { IMEMode: true }) : '';
  return (
    <div class="wq-play">
      <div class="ks-top">
        <CloseButton onClick={onEnd} label="Beenden" />
        <div class="ks-accuracy"><strong>{e.done ? `${Math.round((e.correct / e.done) * 100)} %` : '–'}</strong><small>Treffer</small></div>
        <div class="ks-score"><strong>{e.streak}</strong><small>Serie</small></div>
      </div>
      <div class="wq-prompt" key={`p${e.turn}`} data-target={e.task.shown}>
        {hear
          ? <button class="wq-audio" onClick={() => speak(e.task.readings[0])} aria-label="Nochmal hören"><span aria-hidden="true">🔊</span><small>Nochmal hören</small></button>
          : <span class="nm-shown jp" lang="ja">{e.task.shown}</span>}
        <span class="small muted">{KIND_LABEL[e.task.kind]}</span>
      </div>
      <form class="nm-form" onSubmit={(ev) => { ev.preventDefault(); if (e.answer) next(); else check(); }}>
        <input
          ref={field}
          class={`nm-input ${e.answer ?? ''}`}
          value={input}
          onInput={(ev) => setInput(ev.currentTarget.value)}
          placeholder={hear ? (e.task.kind === 'time' ? 'z. B. 7:30' : e.task.kind === 'date' ? 'z. B. 3/14' : 'Ziffern …') : 'Lesung in Romaji …'}
          inputMode={hear && e.task.kind !== 'time' && e.task.kind !== 'date' ? 'numeric' : 'text'}
          autoComplete="off" autoCorrect="off" autoCapitalize="none" spellcheck={false}
          readOnly={!!e.answer}
          aria-label="Antwort"
        />
        <button class="btn btn-primary" type="submit">{e.answer ? 'Weiter' : 'Prüfen'}</button>
      </form>
      {preview && !e.answer && <p class="nm-preview jp" lang="ja">{preview}</p>}
      {e.answer && (
        <div class={`wq-solution nm-solution ${e.answer}`}>
          <strong class={e.answer === 'right' ? 'text-good' : 'text-bad'}>{e.answer === 'right' ? 'Richtig!' : 'Richtig wäre:'}</strong>
          <span class="jp" lang="ja">{hear ? e.task.shown : e.task.readings[0]}</span>
          {hear && <span class="jp small muted" lang="ja">{e.task.readings[0]}</span>}
          {!hear && e.task.readings.length > 1 && <span class="small muted">auch: <span class="jp" lang="ja">{e.task.readings.slice(1, 4).join(' · ')}</span></span>}
        </div>
      )}
    </div>
  );
}
