import { readingsText } from '../../data/kanji';
import { kanjiMeaningDe, kanjiMeaningEn } from '../../data/kanjiMeaning';
import { primaryDe, primaryEn } from '../../data/wordMeaning';
import { Headword } from '../../pages/dictionary/Ruby';
import type { Kanji, Word } from '../../types';
import { MODE_LABEL, selectionLabel, type CardKind, type CardsConfig } from './config';
import type { CardsStats } from './Play';

interface Props {
  kind: CardKind;
  config: CardsConfig;
  stats: CardsStats;
  onAgain: () => void;
  /** Browse → review the same selection. */
  onReview: () => void;
  onSetup: () => void;
  onExit: () => void;
}

function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function Summary({ kind, config, stats: s, onAgain, onReview, onSetup, onExit }: Props) {
  const label = <p class="muted center small">{selectionLabel(config)} · {MODE_LABEL[config.mode]}</p>;

  if (s.mode === 'browse') {
    return (
      <div class="ks-result">
        {label}
        <h1 class="center">{s.completed ? 'Stapel durchgeblättert!' : 'Pause'}</h1>
        <div class="big-score">
          <strong>{s.cards}</strong>
          <span>{s.cards === 1 ? 'Karte' : 'Karten'} angesehen{s.completed ? '' : ` von ${s.total}`}</span>
        </div>
        <div class="btn-col">
          <button class="btn btn-primary btn-big" onClick={onReview}>Jetzt wiederholen</button>
          <div class="btn-row">
            <button class="btn" onClick={onAgain}>Nochmal blättern</button>
            <button class="btn" onClick={onSetup}>Einstellungen</button>
          </div>
          <button class="btn" onClick={onExit}>Zurück</button>
        </div>
        <p class="small muted center">„Wiederholen“ nimmt dieselbe Auswahl: erst überlegen, dann aufdecken und selbst einschätzen – das zählt für den Dex.</p>
      </div>
    );
  }

  const firstTry = s.cards ? (s.cards - s.missed.length) / s.cards : 0;
  return (
    <div class="ks-result">
      {label}
      <h1 class="center">{s.completed ? 'Runde geschafft!' : 'Gut geübt!'}</h1>
      <div class="big-score">
        <strong>{Math.round(firstTry * 100)} %</strong>
        <span>beim ersten Mal gewusst</span>
      </div>
      <div class="stat-grid">
        <div class="stat"><strong>{s.cards}</strong><span>Karten</span></div>
        <div class="stat"><strong>{s.newlyLearned}</strong><span>neu gelernt</span></div>
        <div class="stat"><strong>{s.again}</strong><span>× Nochmal</span></div>
        <div class="stat"><strong>{formatDuration(s.durationMs)}</strong><span>Dauer</span></div>
      </div>
      <div class="btn-col">
        <button class="btn btn-primary btn-big" onClick={onAgain}>Nächste Runde</button>
        <div class="btn-row">
          <button class="btn" onClick={onSetup}>Einstellungen</button>
          <button class="btn" onClick={onExit}>Zurück</button>
        </div>
      </div>

      <h2 class="section-title">{s.missed.length ? `Noch üben (${s.missed.length})` : 'Alles beim ersten Mal gewusst – stark!'}</h2>
      {s.missed.length > 0 && (
        <ul class="kw-list card">
          {s.missed.map((it) => (kind === 'kanji' ? <KanjiRow key={it.id} k={it as Kanji} /> : <WordRow key={it.id} w={it as Word} />))}
        </ul>
      )}
    </div>
  );
}

function KanjiRow({ k }: { k: Kanji }) {
  return (
    <li>
      <span class="kw-list-word jp" lang="ja">{k.char}</span>
      <span class="muted small"><span class="jp" lang="ja">{readingsText(k)}</span> · {kanjiMeaningDe(k, 2) ?? kanjiMeaningEn(k, 2)}</span>
    </li>
  );
}

function WordRow({ w }: { w: Word }) {
  return (
    <li>
      <span class="kw-list-word"><Headword w={w} /></span>
      <span class="muted small">{primaryDe(w) ?? primaryEn(w)}</span>
    </li>
  );
}
