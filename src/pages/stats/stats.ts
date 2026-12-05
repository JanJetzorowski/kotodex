// Statistics from the stored progress – no extra tracking, no streaks or daily goals.
import { FORM_LABEL, type Form } from '../../data/conjugation';
import { DAY_MS, dayKey } from '../../lib/date';
import { SCRIPT_LABEL, type ScriptChoice } from '../../modes/kana/pool';
import { KIND_LABEL as NUM_LABEL, type NumKind } from '../../modes/numbers/gen';
import { effectiveStage, isGolden, splitProgressId } from '../../services/progress';
import { confusionPairs, type ConfusionPair } from '../../services/weakness';
import type { Progress, Stage } from '../../types';

/** kana · words (meaning / reading) · kanji (meaning / reading) · grammar rules and sentences. */
export type AreaId = 'kana' | 'word-m' | 'word-r' | 'kanji-m' | 'kanji-r' | 'grammar';
export const AREAS: AreaId[] = ['kana', 'word-m', 'word-r', 'kanji-m', 'kanji-r', 'grammar'];
export const AREA_LABEL: Record<AreaId, string> = {
  kana: 'Kana', 'word-m': 'Wörter · Bedeutung', 'word-r': 'Wörter · Lesung',
  'kanji-m': 'Kanji · Bedeutung', 'kanji-r': 'Kanji · Lesung', grammar: 'Grammatik & Sätze',
};

export function areaOf(p: Progress): AreaId {
  if (p.type === 'kana' || p.type === 'grammar') return p.type;
  const reading = splitProgressId(p.itemId).skill === 'reading';
  return `${p.type}-${reading ? 'r' : 'm'}` as AreaId;
}

export interface AreaStats {
  id: AreaId;
  /** Items answered at least once. */
  seen: number;
  /** How many of the seen items are at each stage (1 gesehen … 4 gemeistert, faded stages counted as now). */
  stages: Record<1 | 2 | 3 | 4, number>;
  learned: number;
  golden: number;
  /** Stage dropped because the item was not answered correctly for a long time. */
  faded: number;
  answers: number;
  correct: number;
}

export interface Overview {
  areas: AreaStats[];
  answers: number;
  correct: number;
  /** Distinct items practised today / in the last 7 days. */
  today: number;
  week: number;
}

export function overview(rows: Progress[], now = Date.now()): Overview {
  const byArea = new Map<AreaId, AreaStats>(AREAS.map((id) => [id, {
    id, seen: 0, stages: { 1: 0, 2: 0, 3: 0, 4: 0 }, learned: 0, golden: 0, faded: 0, answers: 0, correct: 0,
  }]));
  const today = dayKey(now);
  let todayCount = 0;
  let week = 0;
  for (const p of rows) {
    if (!p.seen) continue;
    const a = byArea.get(areaOf(p))!;
    const stage = Math.max(1, effectiveStage(p, now)) as 1 | 2 | 3 | 4;
    a.seen++;
    a.stages[stage]++;
    if (stage >= 2) a.learned++;
    if (isGolden(p, now)) a.golden++;
    if (stage < p.stage) a.faded++;
    a.answers += p.seen;
    a.correct += p.correct;
    if (dayKey(p.lastSeen) === today) todayCount++;
    if (now - p.lastSeen < 7 * DAY_MS) week++;
  }
  const areas = [...byArea.values()];
  return {
    areas,
    answers: areas.reduce((s, a) => s + a.answers, 0),
    correct: areas.reduce((s, a) => s + a.correct, 0),
    today: todayCount,
    week,
  };
}

/** Sentences have no short name – they stay out of the "hardest" and "confusions" lists. */
const listable = (p: Progress) => !(p.type === 'grammar' && /^(sent|read):/.test(p.itemId));

/** Highest error rate first (smoothed, at least `minSeen` answers). */
export function hardest(rows: Progress[], n: number, minSeen = 4): Progress[] {
  const rate = (p: Progress) => (p.wrong + 1) / (p.seen + 2);
  return rows
    .filter((p) => p.seen >= minSeen && p.wrong > 0 && listable(p))
    .sort((a, b) => rate(b) - rate(a) || b.wrong - a.wrong)
    .slice(0, n);
}

export interface AreaPair extends ConfusionPair { area: AreaId; }

/** Most frequent confusion pairs per area (both directions together), across all areas. */
export function topConfusions(rows: Progress[], n: number): AreaPair[] {
  const out: AreaPair[] = [];
  for (const area of AREAS) {
    const map = new Map<string, Progress>();
    for (const p of rows) {
      if (areaOf(p) !== area || !listable(p)) continue;
      const id = p.type === 'word' || p.type === 'kanji' ? splitProgressId(p.itemId).itemId : p.itemId;
      map.set(id, id === p.itemId ? p : { ...p, itemId: id });
    }
    out.push(...confusionPairs(map).map((pair) => ({ ...pair, area })));
  }
  return out.sort((a, b) => b.count - a.count).slice(0, n);
}

const CONJ_GROUP: Record<string, string> = {
  v1: 'る-Verben', v5: 'う-Verben', v5u: 'う-Verben auf う', 'v5-tsu': 'う-Verben auf う/つ/る', 'v5-nu': 'う-Verben auf む/ぶ/ぬ',
  v5k: 'う-Verben auf く', v5g: 'う-Verben auf ぐ', v5s: 'う-Verben auf す', 'v5k-s': '行く', 'v5r-i': 'ある', v5aru: 'Höflichkeitsverben',
  'v5u-s': 'Sonderform (問う)', vk: '来る', 'vs-i': 'する', 'adj-i': 'い-Adjektive', 'adj-ix': 'いい', 'adj-na': 'な-Adjektive',
};
const HEAR_LABEL: Record<string, string> = { long: 'langer Vokal', short: 'kurzer Vokal', tsu: 'kleines っ', 'no-tsu': 'ohne っ' };

/** Short German name of a grammar progress item ("て-Form · う-Verben auf む/ぶ/ぬ", "Partikel を"). */
export function grammarName(id: string): string {
  const [kind, a, b] = id.split(':');
  if (kind === 'conj') return `${FORM_LABEL[a as Form] ?? a} · ${CONJ_GROUP[b] ?? b}`;
  if (kind === 'prt') return `Partikel ${a}`;
  if (kind === 'hear') return `Hören: ${HEAR_LABEL[a] ?? a}`;
  if (kind === 'num') return `Zahlen: ${NUM_LABEL[a as NumKind] ?? a}`;
  return id;
}

export const STAGE_ORDER: Stage[] = [4, 3, 2, 1];

/** "Kana-Speed · Hiragana · Dakuten · 60 s", "Kanji-Speed · N5 · 30 s". */
export function recordLabel(key: string): string {
  const parts = key.split(':');
  if (parts[0] === 'kana-speed') {
    const [, script, extras, dur, retype] = parts;
    return ['Kana-Speed', SCRIPT_LABEL[script as ScriptChoice] ?? script, extras?.includes('d') && 'Dakuten', extras?.includes('y') && 'Yōon', `${dur} s`, retype && 'Nachtippen']
      .filter(Boolean).join(' · ');
  }
  if (parts[0] === 'speed-quiz') return `${parts[1] === 'kanji' ? 'Kanji' : 'Wörter'}-Speed · ${parts[2].toUpperCase()} · ${parts[3]} s`;
  return key;
}
