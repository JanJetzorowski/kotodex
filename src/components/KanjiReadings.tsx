// On/Kun readings of a kanji with "On"/"Kun" labels (instead of "ニチ・ジツ / ひ・び").
// `speakable`: every reading is a chip that is read aloud – the reading itself, never the bare kanji
// (text-to-speech would guess one of its readings).
import { formatKun } from '../data/kanji';
import { decodeReading } from '../data/kanjiReadings';
import { speak } from '../lib/speech';
import type { Kanji } from '../types';

const kunList = (k: Kanji) => [...new Map(k.kun.map((r) => [formatKun(r), r.replace(/[.-]/g, '')])).entries()];

export function KanjiReadings({ k, speakable = false }: { k: Kanji; speakable?: boolean }) {
  const kun = kunList(k);
  if (!k.on.length && !kun.length) return <p class="small muted">Keine Lesungen in KANJIDIC2.</p>;
  const chip = (label: string, say: string) => (speakable
    ? <button key={label} class="fc-chip jp" lang="ja" onClick={() => speak(say)} aria-label={`${label} anhören`}>{label}<small aria-hidden="true">🔊</small></button>
    : <span key={label} class="fc-chip jp" lang="ja">{label}</span>);
  return (
    <div class="fc-readings">
      {k.on.length > 0 && <div class="fc-reading-row"><span class="pill">On</span>{k.on.map((r) => chip(r, r))}</div>}
      {kun.length > 0 && <div class="fc-reading-row"><span class="pill">Kun</span>{kun.map(([label, say]) => chip(label, say))}</div>}
    </div>
  );
}

/** Compact one-line variant for quiz options and lists: "On ニチ・ジツ  Kun ひ・～び". */
export function KanjiReadingsInline({ k }: { k: Kanji }) {
  const kun = kunList(k).map(([label]) => label);
  return (
    <span class="kr-inline">
      {k.on.length > 0 && <span><span class="kr-tag">On</span><span class="jp" lang="ja">{k.on.join('・')}</span></span>}
      {kun.length > 0 && <span><span class="kr-tag">Kun</span><span class="jp" lang="ja">{kun.join('・')}</span></span>}
    </span>
  );
}

/** Which reading of `k` the example word k.examples[index] uses: "On ダイ", "Kun おお(きい)", "大人 = おとな". */
export function ExampleReadingTag({ k, index }: { k: Kanji; index: number }) {
  const d = decodeReading(k.exampleReadings?.[index], k.on, k.kun);
  if (!d) return null;
  if (d.kind === 'on' || d.kind === 'kun') {
    return <span class={`er-tag er-${d.kind}`}><b>{d.kind === 'on' ? 'On' : 'Kun'}</b><span class="jp" lang="ja">{d.label}</span></span>;
  }
  if (d.kind === 'special') {
    return <span class="er-tag er-special" title="Sonderlesung: die Kanji werden zusammen gelesen"><span class="jp" lang="ja">{d.group} = {d.label}</span></span>;
  }
  return <span class="er-tag er-special" title="Lesung, die in KANJIDIC2 nicht aufgeführt ist">besondere Lesung</span>;
}
