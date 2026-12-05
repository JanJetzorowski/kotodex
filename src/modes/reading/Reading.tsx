// Lesesätze: short sentences made of words you know (meaning ≥ "gelernt"); tap a word to look it up; furigana
// only where the reading is not "sicher" yet. You read, then reveal the translation and say whether you understood it.
import { useEffect, useMemo, useReducer, useRef, useState } from 'preact/hooks';
import { SpeakButton } from '../../components/QuizAudio';
import { Translation } from '../../components/SentenceText';
import { useCanSpeak } from '../../components/Sheet';
import { ErrorBox, Loading, PageHeader, Segmented, Toggle } from '../../components/ui';
import { kanaReading, loadSentences, rubyParts, type Sentence } from '../../data/sentences';
import { loadAllWords, type WordsMeta } from '../../data/words';
import { db } from '../../db';
import { navigate } from '../../lib/router';
import { unlockAudio } from '../../lib/sound';
import { unlockSpeech } from '../../lib/speech';
import { useAsync } from '../../lib/useAsync';
import { useLiveQuery } from '../../lib/useLiveQuery';
import { useSkillProgress, type SkillMaps } from '../../lib/useSkillProgress';
import { pairOf } from '../../components/SkillStages';
import { WordDetail } from '../../pages/dictionary/WordDetail';
import { recordAnswer } from '../../services/progress';
import { createPicker } from '../../services/selection';
import { getValue, setSetting, setValue, useSettings } from '../../services/settings';
import type { Progress, Word } from '../../types';
import { CloseButton } from '../kana/KanaBoard';
import { needsFurigana, readable, readItemId, type FuriganaMode, type ReadFilter } from './plan';

interface ReadConfig { upTo: number; filter: ReadFilter; furigana: FuriganaMode; }
const DEFAULT_CONFIG: ReadConfig = { upTo: 5, filter: 'one-new', furigana: 'unsure' };
const CONFIG_KEY = 'reading.lastConfig';

export function ReadingPage() {
  const data = useAsync(async () => {
    const words = await loadAllWords();
    const sentences = (await Promise.all(words.meta.levels.map(async (l) => (await loadSentences(l)).map((s) => ({ s, level: l }))))).flat();
    return { words: words.words, meta: words.meta, sentences };
  }, []);
  if (data.status === 'loading') return <Loading />;
  if (data.status === 'error') return <ErrorBox error={data.error} />;
  return <Reading {...data.value} />;
}

interface Data { words: Word[]; meta: WordsMeta; sentences: { s: Sentence; level: number }[]; }

function Reading({ words, meta, sentences }: Data) {
  const [config, setConfig] = useState<ReadConfig | null>(null);
  const [session, setSession] = useState<{ id: number; config: ReadConfig; pool: Sentence[] } | null>(null);
  const wordProg = useSkillProgress('word');
  const kanjiProg = useSkillProgress('kanji');
  const rows = useLiveQuery(() => db.progress.where('type').equals('grammar').toArray(), [], [] as Progress[]);
  const readProg = useMemo(() => new Map(rows.map((p) => [p.itemId, p])), [rows]);
  useEffect(() => { getValue<Partial<ReadConfig>>(CONFIG_KEY, {}).then((c) => setConfig({ ...DEFAULT_CONFIG, ...c })); }, []);

  const poolFor = (c: ReadConfig) => sentences.filter((x) => x.level >= c.upTo && readable(x.s, c.filter, wordProg.meaning)).map((x) => x.s);

  function start(c: ReadConfig) {
    unlockAudio();
    unlockSpeech();
    setConfig(c);
    void setValue(CONFIG_KEY, c);
    setSession({ id: Date.now(), config: c, pool: poolFor(c) });
  }

  if (session) return <Play key={session.id} pool={session.pool} config={session.config} words={words} meta={meta} readProg={readProg} wordProg={wordProg} kanjiReading={kanjiProg.reading} onEnd={() => setSession(null)} />;
  if (!config) return <Loading />;
  return <Setup config={config} levels={meta.levels} count={(c) => poolFor(c).length} onStart={start} />;
}

function Setup({ config, levels, count, onStart }: { config: ReadConfig; levels: number[]; count: (c: ReadConfig) => number; onStart: (c: ReadConfig) => void }) {
  const [c, setC] = useState(config);
  const settings = useSettings();
  const n = count(c);
  return (
    <div class="ks-setup">
      <PageHeader title="Lesesätze" subtitle="Echte Sätze lesen – aus Wörtern, die du schon kannst." onBack={() => navigate('/words')} />
      <div class="card stack">
        <Segmented<number> label="Sätze bis" options={levels.map((l) => ({ value: l, label: `N${l}` }))} value={c.upTo} onChange={(upTo) => setC({ ...c, upTo })} />
        <Segmented<ReadFilter>
          label="Wörter"
          options={[{ value: 'known', label: 'nur bekannte' }, { value: 'one-new', label: 'max. 1 neues' }, { value: 'all', label: 'alle' }]}
          value={c.filter}
          onChange={(filter) => setC({ ...c, filter })}
        />
        <Segmented<FuriganaMode>
          label="Furigana"
          options={[{ value: 'unsure', label: 'wo nötig' }, { value: 'always', label: 'immer' }, { value: 'never', label: 'nie' }]}
          value={c.furigana}
          onChange={(furigana) => setC({ ...c, furigana })}
        />
      </div>
      <div class="ks-setup-info">
        {n ? <span><strong>{n}</strong> Sätze zum Lesen</span> : <span>Noch keine passenden Sätze – lerne erst ein paar Wörter (Vokabel-Quiz, Lernkarten) oder wähle „alle“.</span>}
      </div>
      <button class="btn btn-primary btn-big" disabled={!n} onClick={() => onStart(c)}>Start</button>
      <div class="card"><Toggle label="Sounds" checked={settings.sound} onChange={(v) => setSetting('sound', v)} /></div>
      <details class="howto">
        <summary>So funktioniert's</summary>
        <ul class="plain-list small">
          <li>„Bekannt“ heißt: Die Bedeutung des Worts ist in deinem Wörterdex mindestens „gelernt“. Die Auswahl wächst also mit dir.</li>
          <li>Furigana „wo nötig“: nur über Wörtern, deren Lesung noch nicht „sicher“ ist (Lesung tippen, Hören → Wort, Lernkarten „Lesung“). Steht ein Kanji außerhalb eines bekannten Worts, zählt die Lesung des Kanji (Kanji → Lesung).</li>
          <li>Tippe ein Wort an, um es nachzuschlagen. Erst lesen, dann die Übersetzung aufdecken und ehrlich sagen, ob du ihn verstanden hast – nicht verstandene Sätze kommen öfter wieder.</li>
          <li>Die Sätze stammen von Tatoeba (CC BY 2.0 FR).</li>
        </ul>
      </details>
    </div>
  );
}

interface PlayProps {
  pool: Sentence[];
  config: ReadConfig;
  words: Word[];
  meta: WordsMeta;
  /** Progress of the sentences ("read:<id>"). */
  readProg: Map<string, Progress>;
  wordProg: SkillMaps;
  kanjiReading: Map<string, Progress>;
  onEnd: () => void;
}

function Play({ pool, config, words, meta, readProg, wordProg, kanjiReading, onEnd }: PlayProps) {
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const canSpeak = useCanSpeak();
  const wordsById = useMemo(() => new Map(words.map((w) => [w.id, w])), [words]);
  const engine = useRef<{ picker: ReturnType<typeof createPicker<{ id: string; s: Sentence }>>; s: Sentence; shown: boolean; done: number; understood: number; turn: number } | null>(null);
  if (!engine.current) {
    const picker = createPicker(pool.map((s) => ({ id: readItemId(s.id), s })), readProg, { avoidRecent: Math.min(10, pool.length - 1) });
    engine.current = { picker, s: picker.next().s, shown: false, done: 0, understood: 0, turn: 0 };
  }
  const e = engine.current;
  const [open, setOpen] = useState<Word | null>(null);

  function rate(ok: boolean) {
    e.done++;
    if (ok) e.understood++;
    recordAnswer({ itemId: readItemId(e.s.id), type: 'grammar', correct: ok }).then((p) => e.picker.update(p)).catch((err) => console.error('[progress]', err));
    e.s = e.picker.next().s;
    e.shown = false;
    e.turn++;
    rerender(0);
  }

  // The sentence, split into word spans (tappable) and the text between them; furigana per part where needed.
  const s = e.s;
  const len = [...s.jp].length;
  const pieces: { from: number; to: number; word?: Word }[] = [];
  let at = 0;
  for (const [o, l, id] of (s.w ?? []).slice().sort((a, b) => a[0] - b[0])) {
    if (o < at) continue;
    if (o > at) pieces.push({ from: at, to: o });
    pieces.push({ from: o, to: o + l, word: wordsById.get(id) });
    at = o + l;
  }
  if (at < len) pieces.push({ from: at, to: len });
  const text = (from: number, to: number, word?: Word) => rubyParts(s, from, to).map((p, i) => (p.rt && needsFurigana(p.text, config.furigana, { inWord: !!word, word: word && wordProg.reading.get(word.id), kanji: kanjiReading })
    ? <ruby key={i}>{p.text}<rt>{p.rt}</rt></ruby>
    : <span key={i}>{p.text}</span>));

  return (
    <div class="wq-play">
      <div class="ks-top">
        <CloseButton onClick={onEnd} label="Beenden" />
        <div class="ks-accuracy"><strong>{e.done}</strong><small>gelesen</small></div>
        <div class="ks-score"><strong>{e.understood}</strong><small>verstanden</small></div>
      </div>
      <div class="wq-prompt rd-prompt" key={`p${e.turn}`} data-target={s.id}>
        <p class="rd-sentence jp" lang="ja">
          {pieces.map((p, i) => (p.word
            ? <button key={i} class="rd-word" onClick={() => setOpen(p.word!)} data-word={p.word.id}>{text(p.from, p.to, p.word)}</button>
            : <span key={i}>{text(p.from, p.to)}</span>))}
        </p>
        {canSpeak && <SpeakButton text={kanaReading(s)} label="Satz anhören" />}
      </div>
      {e.shown ? (
        <>
          <div class="wq-solution rd-translation"><Translation s={s} /></div>
          <div class="btn-row rd-rate">
            <button class="btn" onClick={() => rate(false)}>Nicht ganz</button>
            <button class="btn btn-primary" onClick={() => rate(true)}>Verstanden</button>
          </div>
        </>
      ) : (
        <button class="btn btn-primary btn-big" onClick={() => { e.shown = true; rerender(0); }}>Übersetzung zeigen</button>
      )}
      <p class="small muted center">Wörter antippen zum Nachschlagen.</p>
      {open && <WordDetail w={open} meta={meta} progress={pairOf(wordProg, open.id)} onClose={() => setOpen(null)} />}
    </div>
  );
}
