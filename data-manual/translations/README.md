# German translations (EN → DE)

Jan can check English → German himself (he knows both), unlike Japanese data. So where JMdict's
German (WaDoku) is missing or awkward, and for kanji (KANJIDIC2 has no German), we translate the
English glosses. Everything here is marked in the app as "aus dem Englischen übersetzt".

- `words-de.json` → `words[<word id>] = { short, senses? }`
  - `short`: concise German main meaning = translation of the **first English sense** (1–4 glosses,
    `; `-separated). Used in quizzes/lists so German and English lines match.
  - `senses`: one German string per English sense – only for words without German in JMdict.
- `kanji-de.json` → `kanji[<char>] = [German meanings]` (same order as the English, max 6).

Status (2026-12-03): all levels done (N5–N1: 8275 words, 2211 kanji). After a JMdict/JLPT update or a `useSeq` fix, `prepare` picks up only the ids that have no translation yet.

## Workflow

```bash
node scripts/translations.mjs status
node scripts/translations.mjs prepare words 3     # chunks of 450 → data-raw/translate/*.input.json
node scripts/translations.mjs prepare kanji 3     # chunks of 400
# translate every *.input.json into a *.de.json next to it (parallel subagents work well, one per chunk)
node scripts/translations.mjs merge               # validates (every id, sense counts) and merges
npm run data && npm test && npm run build && npm run e2e
```

After a successful merge, move the chunk files out of `data-raw/translate/` (e.g. to
`data-raw/translate-done-<date>/`): `merge` re-applies every chunk it finds there and would overwrite
later hand fixes in `words-de.json` / `kanji-de.json`.

Spot-check a sample of each chunk yourself before committing.

## Rules for the translator (words)

Input: array of `{ id, word, kana, en: [senses], allSenses }`. Output: one JSON object keyed by id:
`{ "<id>": { "short": "…", "senses": ["…"] } }` (`senses` only when `allSenses` is true, same count as `en`).

- Translate what the English says; never add meanings. Knowledge of the Japanese word may only be
  used to pick the right German word when the English is ambiguous (会う "to see" → "(jmdn.) sehen").
- `short`: translation of `en[0]`, 1–4 glosses, most central first.
- Verbs: infinitive without "zu" (to meet → treffen); short hints like "(jmdn.)", "(etw.)" only if needed.
- Nouns: capitalized, no articles; "Lehrer(in)" style is fine. Adjectives: base form.
- Parentheses short and German: "(of time)" → "(zeitlich)", "(polite)" → "(höflich)", counters → "Zählwort für …".
- Interjections/greetings: German equivalent; particles/grammar words: short German explanation.
- Valid JSON (ASCII quotes, UTF-8 umlauts, no trailing commas). Verify every id is present.

## Rules for the translator (kanji)

Input: array of `{ char, readings, en: [keywords] }`. Output: `{ "<char>": ["…", …] }`.

- Same order as the English, merge only exact duplicates, max 6 (drop the least central).
- Nouns capitalized, verbs infinitive, adjectives base form. Radical notes "(no. 47)" → "Radikal Nr. 47";
  "counter for X" → "Zählwort für X".
- Ambiguous English keywords: pick the sense that fits the kanji (本 "present" → "gegenwärtig", not "Geschenk").
