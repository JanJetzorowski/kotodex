// Speed mode for kanji and words: against the clock, pick the meaning (4 options). Countdown hides the first item,
// combo multiplier and records per setting like Kana-Speed. Answers count for the Dex like in the quizzes.
import { useEffect, useMemo, useReducer, useRef, useState } from 'preact/hooks';
import { ErrorBox, Loading, PageHeader, Segmented, Toggle } from '../../components/ui';
import { kanjiConflict, kanjiMeaningDe, kanjiMeaningEn } from '../../data/kanjiMeaning';
import { loadAllKanji } from '../../data/kanji';
import { primaryDe, primaryEn, wordsConflict, wordSimilarity } from '../../data/wordMeaning';
import { loadAllWords } from '../../data/words';
import { db } from '../../db';
import { navigate } from '../../lib/router';
import { sfx, unlockAudio } from '../../lib/sound';
import { useAsync } from '../../lib/useAsync';
import { useLiveQuery } from '../../lib/useLiveQuery';
import { Headword } from '../../pages/dictionary/Ruby';
import { pickDistractors, shuffle } from '../../services/distractors';
import { submitHighscore, useHighscore } from '../../services/highscores';
import { recordAnswer } from '../../services/progress';
import { createPicker } from '../../services/selection';
import { getValue, setSetting, setValue, useSettings } from '../../services/settings';
import type { Kanji, Progress, Word } from '../../types';
import { CloseButton } from '../kana/KanaBoard';
import { DURATIONS, multiplier } from '../kana-speed/config';

export type SpeedKind = 'kanji' | 'word';
type Item = Kanji | Word;
interface SpeedConfig { level: number; duration: number; furigana: boolean; }
const DEFAULT_CONFIG: SpeedConfig = { level: 5, duration: 60, furigana: false };
const COUNTDOWN_STEPS = 3;
const COUNTDOWN_STEP_MS = 700;
const recordKey = (kind: SpeedKind, c: SpeedConfig) => `speed-quiz:${kind}:n${c.level}:${c.duration}`;

const meaningOf = (kind: SpeedKind, it: Item) => (kind === 'kanji'
  ? kanjiMeaningDe(it as Kanji) ?? kanjiMeaningEn(it as Kanji)
  : primaryDe(it as Word) ?? primaryEn(it as Word));

export function SpeedQuizPage({ kind }: { kind: SpeedKind }) {
  const data = useAsync(async () => {
    if (kind === 'kanji') { const k = await loadAllKanji(); return { items: k.kanji.filter((x) => x.jlpt) as Item[], levels: k.meta.levels }; }
    const w = await loadAllWords();
    return { items: w.words as Item[], levels: w.meta.levels };
  }, [kind]);
  if (data.status === 'loading') return <Loading />;
  if (data.status === 'error') return <ErrorBox error={data.error} />;
  return <Speed kind={kind} items={data.value.items} levels={data.value.levels} />;
}

function Speed({ kind, items, levels }: { kind: SpeedKind; items: Item[]; levels: number[] }) {
  const [config, setConfig] = useState<SpeedConfig | null>(null);
  const [run, setRun] = useState<{ id: number; config: SpeedConfig } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const storageKey = `speedQuiz.${kind}.lastConfig`;
  const rows = useLiveQuery(() => db.progress.where('type').equals(kind).toArray(), [kind], [] as Progress[]);
  const progress = useMemo(() => new Map(rows.map((p) => [p.itemId, p])), [rows]);
  useEffect(() => { getValue<Partial<SpeedConfig>>(storageKey, {}).then((c) => setConfig({ ...DEFAULT_CONFIG, ...c })); }, []);

  function start(c: SpeedConfig) {
    unlockAudio();
    setConfig(c);
    void setValue(storageKey, c);
    setResult(null);
    setRun({ id: Date.now(), config: c });
  }
  if (run && !result) {
    return <Play key={run.id} kind={kind} pool={items.filter((x) => x.jlpt === run.config.level)} progress={progress} config={run.config}
      onDone={(r) => setResult(r)} onAbort={() => setRun(null)} />;
  }
  if (run && result) return <ResultView kind={kind} config={run.config} r={result} onAgain={() => start(run.config)} onSetup={() => { setRun(null); setResult(null); }} />;
  if (!config) return <Loading />;
  return <Setup kind={kind} levels={levels} initial={config} onStart={start} />;
}

function Setup({ kind, levels, initial, onStart }: { kind: SpeedKind; levels: number[]; initial: SpeedConfig; onStart: (c: SpeedConfig) => void }) {
  const [c, setC] = useState(initial);
  const settings = useSettings();
  const best = useHighscore(recordKey(kind, c));
  const title = kind === 'kanji' ? 'Kanji-Speed' : 'Wörter-Speed';
  return (
    <div class="ks-setup">
      <PageHeader title={title} subtitle="Gegen die Uhr: die richtige Bedeutung antippen. Combo halten, Rekord knacken." onBack={() => navigate(kind === 'kanji' ? '/kanji' : '/words')} />
      <div class="card stack">
        <Segmented<number> label="Level" options={levels.map((l) => ({ value: l, label: `N${l}` }))} value={c.level} onChange={(level) => setC({ ...c, level })} />
        <Segmented<number> label="Zeit" options={DURATIONS.map((d) => ({ value: d, label: `${d} s` }))} value={c.duration} onChange={(duration) => setC({ ...c, duration })} />
        {kind === 'word' && <Toggle label="Furigana zeigen" hint="Lesung über den Kanji" checked={c.furigana} onChange={(furigana) => setC({ ...c, furigana })} />}
      </div>
      <div class="ks-setup-info">{best ? <span>Rekord: <strong>{best.score}</strong> Punkte ({best.correct} richtig)</span> : <span>Noch kein Rekord für diese Einstellung.</span>}</div>
      <button class="btn btn-primary btn-big" onClick={() => onStart(c)}>Start</button>
      <div class="card"><Toggle label="Sounds" checked={settings.sound} onChange={(v) => setSetting('sound', v)} /></div>
      <details class="howto">
        <summary>So funktioniert's</summary>
        <ul class="plain-list small">
          <li>Nach dem Countdown erscheint {kind === 'kanji' ? 'ein Kanji' : 'ein Wort'} – tippe die richtige von 4 Bedeutungen. Falsch: kurz die Lösung, dann sofort weiter.</li>
          <li>Jede richtige Antwort bringt Punkte, eine lange Combo vervielfacht sie. Rekorde gelten pro Level und Zeit.</li>
          <li>Die Antworten zählen für deinen Dex wie im Quiz. Am PC: Tasten 1–4.</li>
        </ul>
      </details>
    </div>
  );
}

interface Result { score: number; correct: number; wrong: number; bestCombo: number; missed: Item[]; isRecord: boolean; previous?: number; }

function Play({ kind, pool, progress, config, onDone, onAbort }: { kind: SpeedKind; pool: Item[]; progress: Map<string, Progress>; config: SpeedConfig; onDone: (r: Result) => void; onAbort: () => void }) {
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const engine = useRef<{ picker: ReturnType<typeof createPicker<Item>>; target: Item; options: Item[]; flash: { id: string; ok: boolean } | null; phase: 'countdown' | 'running' | 'done'; countdown: number; end: number; score: number; correct: number; wrong: number; combo: number; bestCombo: number; missed: Item[]; turn: number } | null>(null);
  const prog = useRef(new Map(progress)).current;
  const makeOptions = (target: Item) => shuffle([target, ...pickDistractors(target, pool, prog, 3, kind === 'kanji'
    ? { conflicts: kanjiConflict as (a: Item, b: Item) => boolean }
    : { conflicts: wordsConflict as (a: Item, b: Item) => boolean, similarity: wordSimilarity as (a: Item, b: Item) => number })]);
  if (!engine.current) {
    const picker = createPicker(pool, prog, { avoidRecent: 8 });
    const target = picker.next();
    engine.current = { picker, target, options: makeOptions(target), flash: null, phase: 'countdown', countdown: COUNTDOWN_STEPS, end: 0, score: 0, correct: 0, wrong: 0, combo: 0, bestCombo: 0, missed: [], turn: 0 };
  }
  const e = engine.current;
  const timers = useRef<{ tick?: number; cd?: number; flash?: number }>({});

  function next() {
    e.target = e.picker.next();
    e.options = makeOptions(e.target);
    e.flash = null;
    e.turn++;
  }

  async function finish() {
    if (e.phase === 'done') return;
    e.phase = 'done';
    clearInterval(timers.current.tick);
    clearTimeout(timers.current.flash);
    sfx.milestone();
    const total = e.correct + e.wrong;
    const { isRecord, previous } = await submitHighscore(recordKey(kind, config), `speed-quiz:${kind}`, {
      score: e.score, correct: e.correct, wrong: e.wrong, accuracy: total ? e.correct / total : 0,
      perMinute: e.correct / (config.duration / 60), bestCombo: e.bestCombo,
    });
    onDone({ score: e.score, correct: e.correct, wrong: e.wrong, bestCombo: e.bestCombo, missed: e.missed, isRecord, previous: previous?.score });
  }

  function choose(it: Item) {
    if (e.phase !== 'running' || e.flash) return;
    const ok = it.id === e.target.id;
    recordAnswer({ itemId: e.target.id, type: kind, correct: ok, given: ok ? undefined : it.id })
      .then((p) => { prog.set(p.itemId, p); e.picker.update(p); })
      .catch((err) => console.error('[progress]', err));
    if (ok) {
      e.correct++;
      e.combo++;
      e.bestCombo = Math.max(e.bestCombo, e.combo);
      e.score += multiplier(e.combo);
      sfx.correct(Math.min(e.combo, 20));
      next();
    } else {
      e.wrong++;
      e.combo = 0;
      e.missed.push(e.target);
      sfx.wrong();
      e.flash = { id: e.target.id, ok: false };
      timers.current.flash = window.setTimeout(() => { if (e.phase === 'running') { next(); rerender(0); } }, 650);
    }
    rerender(0);
  }

  useEffect(() => {
    sfx.countdown(false);
    timers.current.cd = window.setInterval(() => {
      e.countdown--;
      if (e.countdown <= 0) {
        clearInterval(timers.current.cd);
        sfx.countdown(true);
        e.phase = 'running';
        e.end = performance.now() + config.duration * 1000;
        timers.current.tick = window.setInterval(() => { if (performance.now() >= e.end) void finish(); else rerender(0); }, 100);
      } else sfx.countdown(false);
      rerender(0);
    }, COUNTDOWN_STEP_MS);
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') { onAbort(); return; }
      if (/^[1-4]$/.test(ev.key)) { const it = engine.current!.options[Number(ev.key) - 1]; if (it) choose(it); }
    };
    addEventListener('keydown', onKey);
    return () => { clearInterval(timers.current.cd); clearInterval(timers.current.tick); clearTimeout(timers.current.flash); removeEventListener('keydown', onKey); };
  }, []);

  const counting = e.phase === 'countdown';
  const remaining = counting ? config.duration : Math.max(0, (e.end - performance.now()) / 1000);
  const mult = multiplier(e.combo);
  const optState = (it: Item) => (!e.flash ? '' : it.id === e.flash.id ? 'right' : 'dim');

  return (
    <div class="wq-play">
      <div class="ks-top">
        <CloseButton onClick={onAbort} label="Abbrechen" />
        <div class={`ks-timer ${!counting && remaining <= 5 ? 'urgent' : ''}`} aria-label="Restzeit">{remaining >= 10 ? Math.ceil(remaining) : remaining.toFixed(1)}<small>s</small></div>
        <div class="ks-score"><strong>{e.score}</strong><small>Punkte</small></div>
      </div>
      <div class="ks-timebar" aria-hidden="true"><div style={{ transform: `scaleX(${remaining / config.duration})` }} /></div>
      <div class="wq-prompt sq-prompt" key={`p${e.turn}`} data-target={e.target.id}>
        {counting
          ? <div class="ks-countdown" key={`cd${e.countdown}`} aria-live="assertive">{e.countdown}</div>
          : kind === 'kanji'
            ? <span class="kq-kanji jp" lang="ja">{(e.target as Kanji).char}</span>
            : <span class="wq-word"><Headword w={e.target as Word} furigana={config.furigana} /></span>}
      </div>
      <div class="wq-options">
        {e.options.map((it, i) => (
          <button key={`${e.turn}-${it.id}`} data-id={it.id} class={`wq-option ${optState(it)}`} disabled={counting || !!e.flash} onClick={() => choose(it)}>
            <span class="wq-key" aria-hidden="true">{i + 1}</span>
            <span class="wq-de">{counting ? '…' : meaningOf(kind, it)}</span>
          </button>
        ))}
      </div>
      <div class="ks-stats">
        <span class={`ks-combo ${e.combo >= 10 ? 'hot' : ''}`} key={`m${mult}`}>Combo <strong>{e.combo}</strong>{mult > 1 && <em>×{mult}</em>}</span>
        <span class="text-good">✓ {e.correct}</span>
        <span class="text-bad">✗ {e.wrong}</span>
      </div>
    </div>
  );
}

function ResultView({ kind, config, r, onAgain, onSetup }: { kind: SpeedKind; config: SpeedConfig; r: Result; onAgain: () => void; onSetup: () => void }) {
  const total = r.correct + r.wrong;
  const missed = [...new Map(r.missed.map((x) => [x.id, x])).values()];
  return (
    <div class="ks-result">
      <p class="muted center small">{kind === 'kanji' ? 'Kanji-Speed' : 'Wörter-Speed'} · N{config.level} · {config.duration} s</p>
      <h1 class="center">{r.isRecord ? 'Neuer Rekord!' : 'Geschafft!'}</h1>
      <div class="big-score"><strong>{r.score}</strong><span>Punkte{r.previous !== undefined && !r.isRecord ? ` · Rekord ${r.previous}` : ''}</span></div>
      <div class="stat-grid">
        <div class="stat"><strong>{total ? Math.round((r.correct / total) * 100) : 0} %</strong><span>Treffer</span></div>
        <div class="stat"><strong>{Math.round(r.correct / (config.duration / 60))}</strong><span>pro Minute</span></div>
        <div class="stat"><strong>{r.bestCombo}</strong><span>Beste Combo</span></div>
      </div>
      <div class="btn-col">
        <button class="btn btn-primary btn-big" onClick={onAgain}>Nochmal</button>
        <div class="btn-row">
          <button class="btn" onClick={onSetup}>Einstellungen</button>
          <button class="btn" onClick={() => navigate(kind === 'kanji' ? '/kanji' : '/words')}>Zurück</button>
        </div>
      </div>
      <h2 class="section-title">{missed.length ? `Noch üben (${missed.length})` : 'Keine Fehler – stark!'}</h2>
      {missed.length > 0 && (
        <ul class="kw-list card">
          {missed.map((x) => (
            <li key={x.id}>
              <span class="kw-list-word jp" lang="ja">{kind === 'kanji' ? (x as Kanji).char : <Headword w={x as Word} />}</span>
              <span class="muted small">{meaningOf(kind, x)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
