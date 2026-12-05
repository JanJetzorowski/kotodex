import { toRomaji } from 'wanakana';
import { Sheet, SheetClose, useCanSpeak } from '../../components/Sheet';
import type { WordsMeta } from '../../data/words';
import { speak } from '../../lib/speech';
import { SkillStages, type SkillPair } from '../../components/SkillStages';
import type { Word } from '../../types';
import { posLabels } from './pos';
import { Headword } from './Ruby';
import { WordKanji } from './WordKanji';

/** Dictionary entry: spelling with furigana, reading, meanings DE (fallback EN) + EN, JLPT, audio. */
export function WordDetail({ w, meta, progress, onClose }: { w: Word; meta: WordsMeta; progress?: SkillPair; onClose: () => void }) {
  const canSpeak = useCanSpeak();
  const pos = posLabels(w.pos, meta.posTags);

  return (
    <Sheet label={`Eintrag ${w.kanji ?? w.kana}`} onClose={onClose}>
      <div class="word-head">
        <div class="word-title">
          <span class="word-big"><Headword w={w} /></span>
          <span class="muted">
            <span class="jp" lang="ja">{w.kana}</span> · {toRomaji(w.kana)}
          </span>
          {w.kanji && w.usuallyKana && (
            <span class="small muted">Kanji: <span class="jp" lang="ja">{w.kanji}</span> · meist in Kana geschrieben</span>
          )}
        </div>
        <SheetClose onClose={onClose} />
      </div>

      <div class="word-tags">
        <span class="pill">JLPT N{w.jlpt}</span>
        {pos.map((p) => <span key={p} class="pill">{p}</span>)}
        {canSpeak && <button class="btn btn-small" onClick={() => speak(w.kana)} aria-label="Aussprechen">🔊 Anhören</button>}
      </div>

      <WordProgress p={progress} />

      {w.shortDe && (
        <>
          <h3 class="sub-title">Bedeutung</h3>
          <p class="word-short">{w.shortDe}</p>
          <p class="small muted translated-note">aus dem Englischen übersetzt (erster englischer Sinn)</p>
        </>
      )}

      <h3 class="sub-title">{w.shortDe ? 'Weitere deutsche Bedeutungen' : 'Deutsch'}</h3>
      {w.meaningsDe.length > 0 ? (
        <>
          <ol class="sense-list">{w.meaningsDe.map((m, i) => <li key={i}>{m}</li>)}</ol>
          <p class="small muted translated-note">{w.deFromEn ? 'aus dem Englischen übersetzt – JMdict hat für dieses Wort kein Deutsch' : 'aus WaDoku (über JMdict), nicht nach Häufigkeit sortiert'}</p>
        </>
      ) : (
        <p class="small muted">Keine deutsche Übersetzung in JMdict – siehe Englisch.</p>
      )}

      <WordKanji w={w} />

      <h3 class="sub-title">Englisch</h3>
      <ol class="sense-list muted-list">{w.meaningsEn.map((m, i) => <li key={i}>{m}</li>)}</ol>

      <p class="small muted word-source">
        Quelle: JMdict (EDRDG), deutsch aus WaDokuJT · JLPT-Einstufung: J. Waller (inoffiziell)
        {w.manual && <><br />Deutsche Bedeutungen von Hand bereinigt (data-manual/overrides.json) – bitte prüfen.</>}
      </p>
    </Sheet>
  );
}

/** Dex stages + stats per skill (only once the word was practised). */
function WordProgress({ p }: { p?: SkillPair }) {
  if (!p?.meaning?.seen && !p?.reading?.seen) return null;
  return <SkillStages progress={p} />;
}
