// Find JLPT words whose linked JMdict entry matches Waller's definition worse than another
// JMdict entry with the same spelling (likely mislink → candidate for overrides.json useSeq).
//   node --max-old-space-size=4096 scripts/scan-mislinks.ts 3 2 1
// ALT = another entry with the same spelling fits Waller much better (strong hint); ZERO = no word
// overlap (mostly synonyms or Waller oddities); LATE = Waller only matches later senses. Review by hand.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, untarFirst } from './lib.ts';

const levels = process.argv.slice(2).map(Number);
const dir = join(ROOT, 'data-raw/jmdict');
const eng = JSON.parse(untarFirst(readFileSync(join(dir, readdirSync(dir).find((f) => f.startsWith('jmdict-eng-'))!)), '.json').toString('utf8'));
const overrides = JSON.parse(readFileSync(join(ROOT, 'data-manual/overrides.json'), 'utf8')).entries;

function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((f) => f !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

const STOP = new Set('to a an the of be one s someone something oneself in on at for with by as or and from up out into etc e g esp i is it that this not no very'.split(' '));
const stem = (w: string) => w.replace(/(ing|ed|es|s|ly)$/, '');
const tokens = (s: string) => new Set(s.toLowerCase().replace(/\([^)]*\)/g, ' ').split(/[^a-z]+/).filter((w) => w.length > 1 && !STOP.has(w)).map(stem));
const applies = (list: string[], v?: string) => !v || list.includes('*') || list.includes(v);

const byId = new Map<string, any>(eng.words.map((w: any) => [w.id, w]));
const bySpelling = new Map<string, any[]>();
for (const w of eng.words) for (const t of [...w.kanji, ...w.kana].map((x: any) => x.text)) {
  if (!bySpelling.has(t)) bySpelling.set(t, []);
  bySpelling.get(t)!.push(w);
}
function glossTokens(w: any, kanji?: string, kana?: string, firstOnly = false) {
  const senses = w.sense.filter((s: any) => applies(s.appliesToKanji, kanji) && applies(s.appliesToKana, kana));
  const use = firstOnly ? senses.slice(0, 1) : senses;
  return { toks: tokens(use.flatMap((s: any) => s.gloss.map((g: any) => g.text)).join(' ')), text: senses.slice(0, 3).map((s: any) => s.gloss.map((g: any) => g.text).join('; ')).join(' | ') };
}
const score = (a: Set<string>, b: Set<string>) => (a.size ? [...a].filter((x) => b.has(x)).length / a.size : 0);

for (const lvl of levels) {
  const rows = parseCsv(readFileSync(join(ROOT, 'data-raw/jlpt', `n${lvl}.csv`), 'utf8'));
  const out: string[] = [];
  for (const r of rows) {
    if ([overrides[r.jmdict_seq] ?? []].flat().some((o: any) => o.useSeq || o.leadSenses)) continue;
    const linked = byId.get(r.jmdict_seq);
    if (!linked) continue;
    const kanji = r.kanji || undefined;
    const wt = tokens(r.waller_definition);
    if (!wt.size) continue;
    const lg = glossTokens(linked, kanji, r.kana);
    const ls = score(wt, lg.toks);
    const spelling = kanji ?? r.kana;
    let best: { w: any; s: number; text: string } | undefined;
    for (const alt of bySpelling.get(spelling) ?? []) {
      if (alt.id === linked.id) continue;
      if (!alt.kana.some((k: any) => k.text === r.kana)) continue;
      if (kanji && !alt.kanji.some((k: any) => k.text === kanji)) continue;
      const ag = glossTokens(alt, kanji, r.kana);
      const s = score(wt, ag.toks);
      if (!best || s > best.s) best = { w: alt, s, text: ag.text };
    }
    // also flag when Waller matches only later senses of the linked entry (first sense unrelated)
    const firstS = score(wt, glossTokens(linked, kanji, r.kana, true).toks);
    if (best && best.s >= 0.34 && best.s > ls + 0.25) {
      out.push(`ALT  ${r.jmdict_seq} ${spelling}【${r.kana}】 waller: ${r.waller_definition}\n     linked(${ls.toFixed(2)}): ${lg.text}\n     → ${best.w.id} (${best.s.toFixed(2)}): ${best.text}`);
    } else if (ls === 0) {
      out.push(`ZERO ${r.jmdict_seq} ${spelling}【${r.kana}】 waller: ${r.waller_definition}\n     linked: ${lg.text}`);
    } else if (firstS === 0 && ls >= 0.5) {
      out.push(`LATE ${r.jmdict_seq} ${spelling}【${r.kana}】 waller: ${r.waller_definition}\n     linked: ${lg.text}`);
    }
  }
  console.log(`######## N${lvl}: ${out.length} candidates`);
  console.log(out.join('\n'));
}
