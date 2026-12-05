// Bausteine-Pfad: all kanji up to a level in stages of 10, ordered so that each one is built from parts met before.
// Free to use like the chapters – no forced daily path. Tap a kanji for the detail (with "Meine Eselsbrücke").
import { useEffect, useMemo, useState } from 'preact/hooks';
import { ErrorBox, Loading, PageHeader, Segmented } from '../../components/ui';
import { pairOf } from '../../components/SkillStages';
import { loadAllKanji } from '../../data/kanji';
import { loadParts, partHref, type Part } from '../../data/parts';
import { primaryDe, primaryEn } from '../../data/wordMeaning';
import { loadAllWords } from '../../data/words';
import { navigate } from '../../lib/router';
import { useAsync } from '../../lib/useAsync';
import { useSkillProgress } from '../../lib/useSkillProgress';
import { storageKey, type CardKind, type CardsConfig } from '../../modes/cards/config';
import { effectiveStage } from '../../services/progress';
import { getValue, setValue } from '../../services/settings';
import type { Kanji, Word } from '../../types';
import { Headword } from '../dictionary/Ruby';
import { KanjiDetail } from '../kanjidex/KanjiDetail';
import { STAGE_NAMES } from '../kanadex/labels';
import { buildPath, type Etappe } from './path';

const PREFS_KEY = 'path.prefs';
interface Data { kanji: Kanji[]; levels: number[]; words: Word[]; parts: Part[]; }

export function PathPage() {
  const data = useAsync(async (): Promise<Data> => {
    const [k, w, parts] = await Promise.all([loadAllKanji(), loadAllWords(), loadParts()]);
    return { kanji: k.kanji, levels: k.meta.levels, words: w.words, parts };
  }, []);
  if (data.status === 'loading') return <Loading />;
  if (data.status === 'error') return <ErrorBox error={data.error} />;
  return <KanjiPath {...data.value} />;
}

const partMeaning = (p: Part | undefined) => p?.de ?? p?.en ?? p?.note ?? '';

function KanjiPath({ kanji, levels, words, parts }: Data) {
  const [upTo, setUpTo] = useState(levels[0]);
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [selected, setSelected] = useState<Kanji | null>(null);
  const maps = useSkillProgress('kanji');
  const kanjiByChar = useMemo(() => new Map(kanji.map((k) => [k.char, k])), [kanji]);
  const wordsById = useMemo(() => new Map(words.map((w) => [w.id, w])), [words]);
  const partsByGlyph = useMemo(() => new Map(parts.map((p) => [p.g, p])), [parts]);
  const path = useMemo(() => buildPath(kanji, upTo, parts, words), [kanji, upTo, parts, words]);
  const order = useMemo(() => path.flatMap((e) => e.kanji.map((x) => x.k)), [path]);
  const now = Date.now();
  const learned = (e: Etappe) => e.kanji.filter((x) => effectiveStage(maps.meaning.get(x.k.id), now) >= 2).length;
  const next = path.find((e) => learned(e) < e.kanji.length);

  useEffect(() => {
    getValue<{ upTo?: number }>(PREFS_KEY, {}).then((p) => { if (p.upTo && levels.includes(p.upTo)) setUpTo(p.upTo); });
  }, []);
  // Open the stage to continue with (after loading and when the level changes).
  useEffect(() => { setOpen(new Set(next ? [next.index] : [1])); }, [path]);

  function changeLevel(l: number) {
    setUpTo(l);
    void setValue(PREFS_KEY, { upTo: l });
  }
  const toggle = (i: number) => setOpen((cur) => {
    const s = new Set(cur);
    if (s.has(i)) s.delete(i); else s.add(i);
    return s;
  });

  async function cards(kind: CardKind, e: Etappe) {
    const ids = kind === 'kanji' ? e.kanji.map((x) => x.k.id) : e.words.map((w) => w.id);
    const stored = await getValue<Partial<CardsConfig>>(storageKey(kind), {});
    const custom = { label: `Etappe ${e.index} (bis N${upTo})`, ids, from: 'dem Bausteine-Pfad' };
    await setValue(storageKey(kind), { ...stored, source: 'custom', custom } satisfies Partial<CardsConfig>);
    navigate(kind === 'kanji' ? '/kanji/cards' : '/words/cards');
  }

  const meaningOfPart = (g: string) => {
    const k = kanjiByChar.get(g);
    return k && (k.jlpt ?? 0) >= upTo ? (k.meaningsDe[0] ?? k.meaningsEn[0] ?? '') : partMeaning(partsByGlyph.get(g));
  };
  const totalLearned = path.reduce((s, e) => s + learned(e), 0);
  const pos = selected ? order.indexOf(selected) : -1;

  return (
    <div class="path-page">
      <PageHeader title="Bausteine-Pfad" subtitle="Kanji in einer Reihenfolge, in der jedes aus Teilen besteht, die du schon kennst." onBack={() => navigate('/kanji')} />
      <div class="card stack">
        <Segmented<number> label="Kanji bis" options={levels.map((l) => ({ value: l, label: `N${l}` }))} value={upTo} onChange={changeLevel} />
        <p class="small muted path-summary">
          {path.length} Etappen à 10 Kanji · <strong>{totalLearned}</strong> / {order.length} gelernt (Bedeutung)
        </p>
        {next && (
          <button class="btn btn-primary" onClick={() => { setOpen((s) => new Set([...s, next.index])); document.querySelector(`[data-etappe="${next.index}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>
            Weiter mit Etappe {next.index}
          </button>
        )}
      </div>

      {path.map((e) => {
        const done = learned(e);
        const isOpen = open.has(e.index);
        return (
          <section class="wd-chapter" key={`${upTo}-${e.index}`} data-etappe={e.index}>
            <button class="wd-chapter-head" aria-expanded={isOpen} onClick={() => toggle(e.index)}>
              <span class="wd-chevron" aria-hidden="true">{isOpen ? '▾' : '▸'}</span>
              <strong>Etappe {e.index}</strong>
              <span class="path-preview jp" lang="ja" aria-hidden="true">{e.kanji.map((x) => x.k.char).join('')}</span>
              <span class="small muted">{done} / {e.kanji.length}</span>
            </button>
            {isOpen && (
              <div class="card path-body">
                {e.newParts.length > 0 && (
                  <>
                    <h3 class="sub-title">Neue Bausteine</h3>
                    <div class="path-parts">
                      {e.newParts.map((p) => (
                        <a key={p.g} class="path-part" href={`#${partHref(p.g)}`} data-part={p.g}>
                          <span class="jp" lang="ja">{p.g}</span>
                          <small>{partMeaning(p)}</small>
                        </a>
                      ))}
                    </div>
                  </>
                )}
                <h3 class="sub-title">Kanji</h3>
                <ul class="plain-list path-kanji">
                  {e.kanji.map((x) => {
                    const stage = effectiveStage(maps.meaning.get(x.k.id), now);
                    return (
                      <li key={x.k.id}>
                        <button class="path-row" onClick={() => setSelected(x.k)} data-kanji={x.k.char} aria-label={`${x.k.char}, ${x.k.meaningsDe[0] ?? x.k.meaningsEn[0] ?? ''}, Bedeutung ${STAGE_NAMES[stage]}`}>
                          <span class={`path-char jp stage-${stage}`} lang="ja">{x.k.char}</span>
                          <span class="path-text">
                            <strong>{x.k.meaningsDe[0] ?? x.k.meaningsEn[0] ?? ''}</strong>
                            <span class="small muted path-formula">
                              {x.parts.length
                                ? x.parts.map((g, i) => <span key={g}>{i > 0 && ' + '}<span class="jp" lang="ja">{g}</span> {meaningOfPart(g)}</span>)
                                : 'Grundform – kein weiterer Baustein'}
                            </span>
                            {x.pulled && <span class="small path-pulled">N{x.k.jlpt} · vorgezogen, weil ein leichteres Kanji darauf aufbaut</span>}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {e.words.length > 0 && (
                  <>
                    <h3 class="sub-title">Wörter damit</h3>
                    <ul class="plain-list path-words">
                      {e.words.map((w) => (
                        <li key={w.id}>
                          <span class="path-word"><Headword w={w} /></span>
                          <span class="small">{primaryDe(w) ?? primaryEn(w)}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <div class="btn-row path-actions">
                  <button class="btn" onClick={() => void cards('kanji', e)}>{e.kanji.length} Kanji als Lernkarten</button>
                  {e.words.length > 0 && <button class="btn" onClick={() => void cards('word', e)}>{e.words.length} Wörter als Lernkarten</button>}
                </div>
              </div>
            )}
          </section>
        );
      })}

      <p class="small muted grammar-note">
        Die Methode – erst Bausteine, dann Kanji daraus, mit eigener Eselsbrücke – stammt aus „Remembering the Kanji“; Reihenfolge und
        Bedeutungen hier sind eigene (Bausteine aus KRADFILE, EDRDG). Tipp: Kanji antippen und unter „Meine Eselsbrücke“ eine kleine
        Geschichte aus den Bausteinen schreiben.
      </p>

      {selected && (
        <KanjiDetail
          k={selected}
          kanjiByChar={kanjiByChar}
          wordsById={wordsById}
          progress={pairOf(maps, selected.id)}
          nav={pos >= 0 ? { index: pos, total: order.length, prev: order[pos - 1], next: order[pos + 1] } : undefined}
          onSelect={setSelected}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
