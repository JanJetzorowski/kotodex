// Lernkarten (flashcards) for kanji and words: browse to get to know them, review to rate yourself.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { useCanSpeak } from '../../components/Sheet';
import { ErrorBox, Loading } from '../../components/ui';
import { loadAllKanji } from '../../data/kanji';
import { loadAllWords } from '../../data/words';
import { db } from '../../db';
import { navigate } from '../../lib/router';
import { unlockAudio } from '../../lib/sound';
import { useAsync } from '../../lib/useAsync';
import { useLiveQuery } from '../../lib/useLiveQuery';
import { loadProgressMap } from '../../services/progress';
import { getValue, setValue } from '../../services/settings';
import type { Kanji, Progress, Word } from '../../types';
import type { CardCtx } from './Card';
import { storageKey, type CardKind, type CardsConfig } from './config';
import { chapterIndex, normalizeConfig, orderCards, reviewDeck, selectCards } from './deck';
import { Play, type CardsStats } from './Play';
import { Setup } from './Setup';
import { Summary } from './Summary';

interface Data { kanji: Kanji[]; kanjiLevels: number[]; words: Word[]; wordLevels: number[]; posTags: Record<string, string>; }

export function CardsPage({ kind }: { kind: CardKind }) {
  const data = useAsync(async (): Promise<Data> => {
    const [k, w] = await Promise.all([loadAllKanji(), loadAllWords()]);
    return { kanji: k.kanji, kanjiLevels: k.meta.levels, words: w.words, wordLevels: w.meta.levels, posTags: w.meta.posTags };
  }, []);
  if (data.status === 'loading') return <Loading />;
  if (data.status === 'error') return <ErrorBox error={data.error} />;
  return <Cards key={kind} kind={kind} data={data.value} onExit={() => navigate(kind === 'kanji' ? '/kanji' : '/words')} />;
}

type Phase = 'setup' | 'play' | 'summary';
interface Session { id: number; config: CardsConfig; deck: (Kanji | Word)[]; progress: Map<string, Progress>; }

function Cards({ kind, data, onExit }: { kind: CardKind; data: Data; onExit: () => void }) {
  const items: (Kanji | Word)[] = kind === 'kanji' ? data.kanji : data.words;
  const levels = kind === 'kanji' ? data.kanjiLevels : data.wordLevels;
  const [phase, setPhase] = useState<Phase>('setup');
  const [config, setConfig] = useState<CardsConfig | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [summary, setSummary] = useState<{ config: CardsConfig; stats: CardsStats } | null>(null);
  const rows = useLiveQuery(() => db.progress.where('type').equals(kind).toArray(), [kind], [] as Progress[]);
  const live = useMemo(() => new Map(rows.map((p) => [p.itemId, p])), [rows]);
  const index = useMemo(() => chapterIndex(items, levels, kind), [items, levels, kind]);
  const canSpeak = useCanSpeak();
  const ctx = useMemo<CardCtx>(() => ({
    wordsById: new Map(data.words.map((w) => [w.id, w])),
    kanjiByChar: new Map(data.kanji.map((k) => [k.char, k])),
    posTags: data.posTags,
    canSpeak,
  }), [data, canSpeak]);

  useEffect(() => {
    getValue<Partial<CardsConfig>>(storageKey(kind), {}).then((c) => setConfig(normalizeConfig(c, items, levels, kind)));
  }, [kind]);

  async function start(c: CardsConfig) {
    unlockAudio();
    setConfig(c);
    void setValue(storageKey(kind), c);
    const cards = selectCards(items, c, kind);
    const progress = await loadProgressMap(cards.map((it) => it.id));
    const deck = c.mode === 'review' ? reviewDeck(cards, index, progress, c.roundSize) : orderCards(cards, c.order, index);
    if (!deck.length) return;
    setSession({ id: Date.now(), config: c, deck, progress });
    setPhase('play');
  }

  function end(stats: CardsStats) {
    if (!session) return;
    // Closed right away (nothing looked at / rated) → back to the setup.
    if (stats.mode === 'review' ? stats.cards === 0 : !stats.completed && stats.cards <= 1) { setPhase('setup'); return; }
    setSummary({ config: session.config, stats });
    setPhase('summary');
  }

  return (
    <div class="flashcards">
      {phase === 'setup' && config && (
        <Setup kind={kind} items={items} levels={levels} progress={live} initial={config} onStart={start} onBack={onExit} />
      )}
      {phase === 'play' && session && (
        <Play key={session.id} kind={kind} deck={session.deck} config={session.config} ctx={ctx} index={index} progress={session.progress} onEnd={end} />
      )}
      {phase === 'summary' && summary && (
        <Summary
          kind={kind}
          config={summary.config}
          stats={summary.stats}
          onAgain={() => start(summary.config)}
          onReview={() => start({ ...summary.config, mode: 'review' })}
          onSetup={() => setPhase('setup')}
          onExit={onExit}
        />
      )}
    </div>
  );
}
