// Checks the hand-written irregular readings in src/data/numbers.ts against JMdict (where JMdict has an entry):
// days of the month (一日 = ついたち …), months, a few hours and minutes.   node scripts/check-numbers.ts
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DAY_IRREGULAR, minuteReadings, MONTH, timeReadings } from '../src/data/numbers.ts';
import { RAW, untarFirst } from './lib.ts';

const K = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
const kanjiNumber = (n: number) => (n <= 10 ? K[n] : n < 20 ? `十${K[n - 10]}` : `${K[Math.floor(n / 10)]}十${n % 10 ? K[n % 10] : ''}`);
const file = readdirSync(join(RAW, 'jmdict')).filter((f) => f.startsWith('jmdict-eng-')).sort().pop()!;
const jm = JSON.parse(untarFirst(readFileSync(join(RAW, 'jmdict', file)), '.json').toString('utf8')).words as { kanji: { text: string }[]; kana: { text: string }[] }[];
const readingsOf = (spelling: string) => jm.filter((e) => e.kanji.some((k) => k.text === spelling)).flatMap((e) => e.kana.map((k) => k.text));

let ok = 0, bad = 0, missing = 0;
const check = (spelling: string, ours: string[]) => {
  const theirs = readingsOf(spelling);
  if (!theirs.length) { missing++; return; }
  if (ours.some((r) => theirs.includes(r))) ok++;
  else { bad++; console.log(`✗ ${spelling}: ours ${ours.join('/')} – JMdict ${theirs.join('/')}`); }
};
for (const [d, r] of Object.entries(DAY_IRREGULAR)) check(`${kanjiNumber(Number(d))}日`, [r]);
for (const [m, r] of Object.entries(MONTH)) check(`${kanjiNumber(Number(m))}月`, [r]);
for (const h of [4, 7, 9]) check(`${kanjiNumber(h)}時`, timeReadings(h, 0));
for (const m of [1, 3, 6, 8, 10]) check(`${kanjiNumber(m)}分`, minuteReadings(m));
console.log(`JMdict agrees: ${ok}, disagrees: ${bad}, not in JMdict: ${missing}`);
process.exit(bad ? 1 : 0);
