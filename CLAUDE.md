# kotodex – Projektplan für Claude Code

Japanisch-Lern-App für Jan (privat, nicht kommerziell). Spielerisch lernen wie bei
einem Arcade-Trainer: freie Tabs, endlose Modi, Speed-Runs, Sammel-Dex – kein starrer
Tagesplan, keine Paywall. Langfristiges Ziel: Nihondex vollständig ersetzen (N5 → N1).

## Arbeitsregeln (immer gültig)

- **Niemals den Rechner herunterfahren, neu starten oder abmelden** – auch nicht
  angekündigt oder mit Timer. Nur wenn Jan es im jeweiligen Moment ausdrücklich sagt.
- UI-Sprache: Deutsch. Code, Kommentare, Commit-Messages: Englisch.
- **Keine japanischen Daten erfinden.** Wörter, Lesungen, Bedeutungen, Kanji-Infos kommen
  aus den Datenquellen unten. Von Hand ergänzte Inhalte (z. B. fehlende deutsche
  Bedeutungen, Merksätze) im Datensatz mit `"manual": true` markieren, damit Jan sie prüfen kann.
- Kleine, funktionierende Schritte. Nach jedem Feature: im Browser im iPhone-Viewport
  (390×844) testen, dann committen.
- Vor dem Einbinden einer neuen Datenquelle oder Bibliothek die Lizenz prüfen und in
  `LICENSES.md` + Info-Seite der App eintragen.

## Nutzer & Stand

- Jan, 25, CS-Hintergrund, Anfänger: Hiragana und Katakana kann er lesen, Wörter und
  Kanji noch nicht.
- Hauptgerät: iPhone (Safari, App auf dem Homescreen). Zweitgerät: PC-Browser.
- Mochte am meisten: Kuuuube-Kana-Quiz (Zeichen sehen → tippen, endlos) und die
  Nihondex-Minispiele (Kana-Speed). Mag keine unklaren Abläufe und keine erzwungenen
  „Heute lernen“-Pfade.

## Plattform & Technik

- **PWA, offline-first.** Nach dem ersten Laden muss alles ohne Internet funktionieren
  (Service Worker cacht App + Daten). Installation über Safari → „Zum Home-Bildschirm“.
  Wichtig: Nur als Homescreen-App bleiben die Daten auf iOS dauerhaft erhalten.
- Stack: **Vite + TypeScript + Preact**, `vite-plugin-pwa` (Manifest + Service Worker),
  **Dexie** (IndexedDB) für den Lernfortschritt, **WanaKana** für Romaji → Kana.
- Hosting: GitHub Pages (öffentliches Repo) per GitHub Action. Base-Path beachten.
- Mobile-first: große Touch-Ziele (≥ 44 px), Safe-Area-Insets, Dark Mode als Standard,
  Light Mode per System. Japanische Schrift über Systemfonts (iOS: Hiragino, Windows:
  Yu Gothic / Meiryo) – keine Webfonts nötig, damit es offline klappt.
- Audio: Web Speech API (`ja-JP`). Prüfen, ob eine japanische Stimme verfügbar ist;
  sonst Audio-Knöpfe ausblenden. (Auf dem iPhone geht es offline, wenn die japanische
  Stimme in den iOS-Einstellungen geladen ist – in der Info-Seite erklären.)
- **Backup:** Fortschritt als JSON exportieren/importieren (Einstellungen).
  `navigator.storage.persist()` beim Start anfragen.

## Datenquellen (alle frei, für private Nutzung unproblematisch)

| Quelle | Wofür | Lizenz |
|---|---|---|
| JMdict über `scriptin/jmdict-simplified` (JSON, Versionen `eng` + `ger`) | Wörterbuch, Lesungen, Bedeutungen DE/EN | CC BY-SA 4.0 (EDRDG) |
| KANJIDIC2 über `jmdict-simplified` | Kanji: on/kun-Lesungen, Bedeutungen, Strichzahl | CC BY-SA 4.0 (EDRDG) |
| JLPT-Listen von Jonathan Waller (tanos.co.uk, z. B. über ein GitHub-Repo) | Einteilung N5–N1 (inoffiziell) | CC BY – Lizenz des konkreten Repos prüfen |
| Tatoeba (später) | Beispielsätze | CC BY 2.0 FR |
| JmdictFurigana (Doublevil) | Welche Lesung ein Kanji in einem Beispielwort hat (Pipeline `build-kanji.ts`) | CC BY-SA (wie JMdict; Code MIT) |
| KanjiVG (später) | Strichfolge zum Nachzeichnen | CC BY-SA 3.0 |
| WanaKana | Romaji ↔ Kana | MIT |

- Deutsche Bedeutungen in JMdict stammen aus WaDokuJT. Nicht jeder Eintrag hat Deutsch →
  dann Englisch anzeigen (mit kleinem „EN“-Hinweis).
- **Datenpipeline:** `scripts/build-data.ts` lädt die Rohdaten nach `data-raw/` (in
  `.gitignore`), verknüpft JLPT-Listen mit JMdict (über Schreibung + Lesung) und schreibt
  kompakte JSON-Dateien nach `public/data/` (z. B. `words-n5.json`, `kanji-n5.json`,
  pro Level getrennt). Neue JMdict-Version = Skript erneut laufen lassen.
- **Info-Seite in der App** mit allen Quellen, Lizenzen und Links (EDRDG verlangt eine
  sichtbare Quellenangabe).
- **Korrekturen an Quelldaten** nur über `data-manual/overrides.json` (Operationen: `keepGlossesDe`,
  `removeGlossesDe`, `dropDe`, `useSeq` = falsch verknüpften JMdict-Eintrag umleiten, `onlyFor` =
  nur für eine Schreibung (oder `"余り【あんまり】"` = Schreibung + Lesung; pro JMdict-Nummer auch eine Liste mit je einem
  `onlyFor`), `leadSenses` = bei zusammengelegten JMdict-Einträgen (開ける/明ける, 飛ぶ/跳ぶ) die passenden englischen
  Bedeutungen nach vorn holen (dann `short` in `words-de.json` von Hand an den neuen ersten Sinn anpassen), `kana` = Wallers
  Lesung passt nicht zu seiner Definition (反る als かえる statt そる); jeweils mit Begründung) – nie still im Skript oder in `public/data/`.
  Zusätzlich entfernt die Pipeline automatisch eindeutige Eigennamen-Glossen (Orte, Personen, Werke).
  Schreibung: Listet Waller eine Form, die JMdict als veraltet/selten/unregelmäßig markiert (Tags io/oK/rK/sK/iK, z. B. 明い,
  終る, 上る【あがる】, 不便【ふびん】), nimmt die Pipeline die reguläre JMdict-Schreibung derselben Lesung (73 Fälle, 2026-12-04,
  im Log aufgelistet). Dadurch fielen 34 Dubletten weg (dasselbe Wort stand mit alter Schreibung in N5–N3 und mit neuer in N1/N2).
  Jan kann japanische Daten nicht selbst prüfen (Anfänger) – Datenqualität ist Claudes Aufgabe.
- **Übersetzungen Englisch → Deutsch** (Jans Wunsch, 2026-12-03) liegen in `data-manual/translations/`
  (`words-de.json`: `short` = kurze deutsche Hauptbedeutung aus dem ersten englischen Sinn, `senses` für
  Wörter ohne JMdict-Deutsch; `kanji-de.json`: deutsche Kanji-Bedeutungen). Von Claude übersetzt, in der
  App als „aus dem Englischen übersetzt“ gekennzeichnet; Jan kann sie gegen die englische Zeile prüfen.
  Stand: N5–N1 übersetzt (2026-12-03). Betroffene
  Einträge bekommen `manual: true`. Die Pipeline listet verdächtig lange deutsche Bedeutungen
  zur Prüfung auf (JMdict-ger/WaDoku mischt z. B. bei Zahlwörtern fremde Glossen ein).

## Datenmodell

```ts
type ItemType = 'kana' | 'word' | 'kanji' | 'grammar'; // grammar: eine Regel, z. B. "conj:te:v5-nu"

interface Kana  { id: string; char: string; romaji: string[]; script: 'hira'|'kata';
                  group: 'basic'|'dakuten'|'handakuten'|'yoon'|'extended'; }
interface Word  { id: string; kanji?: string; kana: string; meaningsDe: string[];
                  meaningsEn: string[]; jlpt: 5|4|3|2|1; pos: string[]; image?: string;
                  manual?: boolean; usuallyKana?: boolean /* JMdict „uk“ */; }
interface Kanji { id: string; char: string; on: string[]; kun: string[];
                  meaningsDe: string[]; meaningsEn: string[]; strokes: number;
                  jlpt?: number; examples: string[] /* Word-IDs */; parts?: string[];
                  mnemonic?: string; manual?: boolean; }

interface Progress { itemId: string; type: ItemType; seen: number; correct: number;
                     wrong: number; streak: number; bestStreak: number;
                     lastSeen: number; lastCorrect: number; stage: 0|1|2|3|4;
                     confusions: Record<string, number>; /* falsche Antwort → Anzahl */ }
```

- **Zwei Fähigkeiten bei Kanji und Wörtern** (seit 2026-12-05): Bedeutung = bisherige ID (`kanji-休`, `jm-…`; aller Alt-Fortschritt
  zählt als Bedeutung), Lesung = `<ID>:r` mit gleichem `type`. `progressId`/`skillMap`/`loadProgressMap(ids, skill)`/
  `recordAnswer({ …, skill })` in `services/progress.ts` geben Fortschritt immer nach Item-ID geschlüsselt zurück (Lesungs-Zeilen mit
  `itemId` = Item-ID); Live-Daten über `useSkillProgress(type)` (`lib/`). Kana/Grammatik haben nur eine Fähigkeit.

- Kana-Tabelle (Gojūon, Dakuten, Handakuten, Yōon, später erweiterte Katakana wie ファ,
  ティ) darf von Hand als Datei angelegt werden. Romaji nach Hepburn, Varianten
  akzeptieren: shi/si, chi/ti, tsu/tu, fu/hu, ji/zi, ja/jya/zya, wo/o (を), n/nn (ん).
- **Bilder:** Feld `image` pro Wort (Emoji oder Pfad zu einer Datei in `public/img/`).
  Bild-Modi nutzen nur Wörter, die ein Bild haben. Abstrakte Wörter nie im Bild-Modus.
  Stand: 259 Emoji für N5–N3 in `public/data/images.json` (von Claude, `manual`; Schlüssel „Schreibung【Lesung】“ oder Kana,
  `loadAllWords` setzt `image`; Unit-Test prüft Eindeutigkeit). Regeln: jedes Emoji nur einmal, keine verwechselbaren Bilder im
  selben Level (🚉/🚃, 🖊️/🖋️, 🍬/Süßigkeiten), keine Bilder, die zur deutschen Hauptbedeutung nicht passen (熱 = „Hitze“ ≠ 🤒).

## Fortschritt, Dex & Fehler-Tracking

- **Dex-Stufen:** 0 neu · 1 gesehen · 2 gelernt · 3 sicher · 4 gemeistert. Aufstieg über
  richtige Antworten in Folge über mehrere Tage, Abstieg bei Fehlern. Ein Eintrag
  **verblasst**, wenn er lange nicht richtig beantwortet wurde (Stufe sinkt). Bei langer
  Fehlerfrei-Serie wird der Eintrag golden.
- **Gewichtete Auswahl** in allen Modi: Items mit hoher Fehlerquote, niedriger Stufe oder
  langer Pause kommen öfter dran.
- **Verwechslungen** speichern (z. B. bei ツ „shi“ getippt → シ). Diese Paare dienen als
  absichtlich ähnliche falsche Antworten im Multiple Choice und speisen das
  Verwechslungs-Training.
- Neue Items: Bei einem Fehler wird die Lösung kurz angezeigt (lernen durchs Spielen).

## Tabs & Modi

Freie Tabs, jeder Modus jederzeit spielbar, beliebig lange.

**Kana** · **Wörter** · **Kanji** · **Grammatik** · **Dex** · **Wörterbuch** (Tab-Label „Suche“) · Mehr (Einstellungen/Info)

### Version 1 (zuerst bauen, in dieser Reihenfolge)

1. **Projektgerüst:** Vite/TS/Preact, PWA (offline), Tab-Navigation, Dexie,
   Einstellungen mit Backup-Export/-Import, Info-Seite mit Lizenzen.
2. **Kana-Speed** (nach Jans Vorbild aus Nihondex):
   - Vorher wählen: Hiragana / Katakana / Gemischt; optional Dakuten, Yōon.
   - Vorher wählen: 15 / 30 / 60 / 120 Sekunden.
   - Oben das aktuelle Zeichen groß, daneben die **nächsten 2** in einer Leiste.
   - Eingabe in Romaji wird **live zu Kana** umgewandelt (WanaKana). Stimmt die Eingabe,
     geht es sofort weiter, ohne Enter. Falsch: kurz rot, Lösung zeigen, Fehler zählen.
     Sonderfall ん: „n“ akzeptieren, sobald das Zeichen ん gefragt ist.
   - Ende: Punkte, Trefferquote, Zeichen pro Minute, Liste der Fehler, Highscore pro
     Einstellung. Combo-Zähler während des Laufs. Sounds (abschaltbar).
3. **Kana-Endlos** (wie Kuuuube): endlose Version von Kana-Speed – einzelne Zeichen
   inkl. Dakuten/Yōon, ohne Timer, gewichtete Auswahl, laufende Trefferquote.
   (Jans Entscheidung: keine Zeichenfolgen/Wörter standardmäßig – Wörter kommen später als
   eigener Modus oder per Schalter, siehe Version 2+.)
4. **Kanadex:** Kana-Tabelle als Sammlung, jede Zelle zeigt die Dex-Stufe; Umschalter
   auf **Fehler-Heatmap** (Färbung nach Fehlerquote). Antippen → Details und Verwechslungen.
5. **Wörterbuch (N5):** Suche über Romaji, Kana, Kanji, Deutsch und Englisch. Eintrag:
   Schreibung, Lesung (Furigana), Bedeutungen DE (Fallback EN), JLPT-Level, Audio-Knopf.
   Filter nach Level. Nur Nachschlagen, keine Abfrage.

### Version 2+ (später, als eigene Module)

- ✅ Wörter (2026-12-03): Vokabel-Quiz (Wort ↔ Bedeutung, Hören → Wort, 4 Optionen, Verwechslungen als
  Distraktoren) und „Lesung tippen“; alle Level N5–N1 in Kapiteln à 30 Wörter (feste, gemischte
  Reihenfolge), neue Wörter dosiert (max. 8 „in Arbeit“). Offen: Bild → Wort (braucht `image`-Daten).
- Später evtl.: wichtige Wörter außerhalb der JLPT-Listen (JMdict „common“, braucht gute Filterung).
  Geprüft (2026-12-05): 顔, 父, 母, 日本語, 私たち fehlen auch in Wallers archivierten Originallisten (Wayback, tanos.co.uk ist offline) –
  bewusst nicht ergänzt.
- ✅ Kana-Wörter lesen (eigener Modus „Kana-Wörter“, 2026-12-03): echte N5-Wörter in Kana tippen,
  っ/ー/erweiterte Katakana, danach Bedeutung + Kanji.
- Kanji: Bild/Bedeutung → Kanji, Kanji-Wort → Lesung tippen, ähnliche Kanji
  unterscheiden, aus Bausteinen zusammensetzen, Merksätze. Speed-Modus für Kanji/Wörter.
- ✅ Wörterdex (im Dex-Tab, nach Kapiteln). Offen: Kanjidex.
- ✅ Verwechslungs-Training (automatisch aus Fehlerdaten) – umgesetzt als „Schwächen-Training“
  (Problemzeichen abarbeiten + Verwechsler-Paare, „Üben“-Knopf im Kanadex), 2026-12-03.
- ✅ Hör-Unterscheidung: lange Vokale und kleines っ (おばさん/おばあさん, きて/きって) – Modus „Lang oder kurz?“ (2026-12-05).
- Zahlen, Uhrzeit, Datum.
- Kurze Lesesätze nur aus bekannten Wörtern, mit Antippen zum Nachschlagen; Furigana nur
  über Kanji, die noch nicht „sicher“ sind.
- Grammatik: Partikel-Lücken, Satzbau-Kacheln, Konjugation. Inhalte von Hand schreiben,
  als `manual` markieren und von Jan gegen Tae Kims Guide prüfen lassen.
- Kana und Kanji mit dem Finger nachzeichnen (KanjiVG enthält auch Hiragana/Katakana; Jans Wunsch: nicht nur Kanji).
- N4 → N1: nur neue Daten-Dateien über die Pipeline, keine Code-Änderung nötig.

## Architektur-Leitlinie für Erweiterbarkeit

- Jeder Spielmodus ist ein eigenes Modul mit einheitlicher Schnittstelle: bekommt einen
  Item-Pool + Einstellungen, liefert Antworten an einen zentralen `progress`-Service.
- Inhalte liegen nur in `public/data/*.json`, nie im Code.
- Auswahl-Logik (Gewichtung, Verwechslungen, Dex-Stufen) zentral in einem Service, damit
  alle Modi davon profitieren.

## Stand & Übergabe (2026-12-05)

**Live:** https://janjetzorowski.github.io/kotodex/ – jeder Push auf `main` deployt per GitHub Action.
Git-Identität ist repo-lokal gesetzt (GitHub-noreply-Adresse, nie die private Mail). Jan testet auf
dem iPhone (Homescreen-PWA) und hat Claude für Commits/Pushes freie Hand gegeben.

**Fertig:** Version 1 komplett (Gerüst/PWA, Kana-Speed mit Countdown, Kana-Endlos, Kanadex,
Wörterbuch) plus: Schwächen-Training (Problemzeichen + Verwechsler, „Üben“ im Kanadex),
Kana-Wörter (っ/ー/erweiterte Katakana), Vokabel-Quiz (JP→DE, DE→JP, Hören), Lesung tippen,
Kapitel (Wörter 30, Kanji 20) mit dosiertem Lernen (max. 8 „in Arbeit“), Wörterdex, Kanji-Tab,
Kanji-Quiz (Bedeutung/Lesung, ähnliche Kanji als Distraktoren), Kanjidex, Einstellung
„Englisch zusätzlich zeigen“, Kana-Speed-Vertipper zählen nicht für den Dex, Backup-Import „Zusammenführen“,
Lernkarten für Kanji und Wörter (Durchblättern + Wiederholen; bei Jōyō/Alle in Häufigkeits-Blöcken à 20), Kanji-Übersicht (Kanjidex: N5–N1/Jōyō/Alle, nach Kapitel/
Häufigkeit/Strichzahl in 20er-Gruppen, „Diese 20 als Lernkarten“ je Gruppe, Detail mit Vor/Zurück, Audio und markierter Lesung je
Beispielwort). Kapitel = Häufigkeit innerhalb eines Levels; nur bei Jōyō/Alle mischt „Häufigkeit“ die Level.
Lesung-Schalter während der Runde (Vokabel-Quiz, Kanji → Bedeutung) und 🔊 nach der Antwort in Quiz, Lesung tippen, Kana-Wörter.
Grammatik-Tab mit Konjugations-Trainer und Erklärkarten (Verbgruppen, ます, ない, て/た, ている, Potential, Willensform, い-/な-Adjektive).
Seit 2026-12-05 außerdem: Grammatik-Tab komplett (Satzbau-Kacheln, Partikel-Lücken, 13 Erklärkarten in 3 Gruppen), Bausteine,
„Meine Eselsbrücke“, Gist-Abgleich iPhone ↔ PC, Hör-Rätsel, „Lang oder kurz?“, Lesesätze, Zahlen & Zeit, Kanji-/Wörter-Speed
(Details je Punkt in der Roadmap unten). Tab „Wörterbuch“ heißt in der Leiste „Suche“.

**Daten:** Wörter N5–N1 (8241, Waller/JMdict), Kanji N5–N1 (2211, KANJIDIC2/KRADFILE/Waller) + 172 Jōyō-Kanji ohne
JLPT-Level (`kanji-joyo.json`, KANJIDIC2 grade ≤ 8) = alle 2136 Jōyō. Beispielwörter tragen `exampleReadings` (On/Kun/Sonderlesung,
Codes in `src/data/kanjiReadings.ts`, aus JmdictFurigana; die Pipeline nimmt zuerst ein Beispiel pro Lesung).
196 Korrekturen in `data-manual/overrides.json` – alle Level geprüft (N5/N4 von Hand; N3–N1 am 2026-12-04, siehe
„Nächste Schritte“ Punkt 1). Deutsche Übersetzungen
aus dem Englischen: N5–N1 fertig (Workflow für Nachträge: `data-manual/translations/README.md`).

**Arbeiten & Testen**
- `npm test` (Unit, vitest) · `npm run build` · `npm run e2e` (14 Browser-Suites headless gegen
  `vite preview`, iPhone-Viewport; Chrome-Pfad per `CHROME_PATH`) · `npm run data` (Wörter + Kanji).
  Headless-Chrome hat keine japanische Stimme → `fakeJapaneseVoice(c)` aus `e2e/cdp.mjs` (vor der ersten Navigation)
  zeigt die 🔊-Knöpfe und protokolliert Gesprochenes in `window.__spoken`.
- `node scripts/translations.mjs status|prepare|merge` für weitere Übersetzungen (parallel mit
  Subagents, danach Stichprobe selbst prüfen).
- Vor jedem Commit: Typecheck, Unit-Tests, Build, betroffene E2E-Suites.

**Roadmap – Reihenfolge (mit Jan, 2026-12-04; Details in „Nächste Schritte“ unten)**
Jans Reihenfolge ab 2026-12-05 („folg der Reihenfolge“): 1 Bausteine ✅ · 2 „Meine Eselsbrücke“ ✅ · 3 Gist-Sync ✅ · 4 Hör-Rätsel ✅
(Wort hören → Kanji-Schreibweise) · 5 Hör-Unterscheidung (lange Vokale, っ) ✅ · 6 Lesesätze aus bekannten Wörtern ✅ · 7 ✅ Zahlen/Uhrzeit/
Datum · 8 Speed-Modus Kanji/Wörter ✅ · getrennter Fortschritt Bedeutung ↔ Lesung ✅
· 9 Bild → Wort ✅ · 10 mehr Konjugationsformen (ている, Potential, Willensform) ✅ · 11 Statistik-Seite ✅
· 12 Nachzeichnen (optional; Jan 2026-12-05: „erstmal nicht“ – KanjiVG r20260714, xml.gz 3,6 MB, wäre die Quelle).
Danach (Jan, 2026-12-05): Hören → Bild ✅ · Kanji über Bausteine (Bausteine-Pfad) ✅ · **jetzt Testphase: Jan testet die App, keine neuen
Features, bis er sich meldet** (dann Feedback abarbeiten). Nebenbei (Daten): ✅ 7 Kanji ohne Level und fehlende Waller-Wörter geprüft (bleiben so), offen: Satz-Übersetzungen
N3–N1, Partikel-Meldungen aus Jans Backup prüfen.
Bedeutung ↔ Lesung ✅ (2026-12-05, Jans Entscheidungen: Dex mit Umschalter, Lernkarten-Fähigkeit vorher wählen, Alt-Fortschritt nur
Bedeutung): Zuordnung Bedeutung ← Kanji-Quiz k-m/m-k, Kanji-/Wörter-Speed, Vokabel-Quiz JP↔DE; Lesung ← Kanji-Quiz k-r, Lesung tippen,
Hören → Wort, Hör-Rätsel (`directionSkill` in den Mode-Configs); Lernkarten „Wiederholen“ mit `CardsConfig.skill` (Lesung bei Wörtern
nur mit Kanji-Schreibung). Dosierung („in Arbeit“), Gewichtung und Kapitel-Zähler je Fähigkeit; Setups zeigen „Zählt im Dex für …“
(`SkillHint`). Kanjidex/Wörterdex: Anzeige Bedeutung · Lesung · Fehler (Heatmap über beide, `pages/dexView.ts`), Details zeigen beide
Stufen (`SkillStages`), Kanji-/Wörter-Tab je ein Balken pro Fähigkeit (`LevelOverview`). Lesesätze: „bekannt“ = Bedeutung ≥ gelernt,
Furigana „wo nötig“ = Lesung des Worts < sicher (außerhalb verknüpfter Wörter: Lesung der Kanji).
Bausteine-Pfad ✅ (2026-12-05): `#/kanji/path` (`src/pages/path/`, Karte im Kanji-Tab). Alle Kanji von N5 bis zum gewählten Level in
Etappen à 10; `pathOrder`: ein Kanji kommt erst, wenn alle seine Teile, die selbst Kanji des Pfads sind, schon dran waren; sonst
leichtestes Level zuerst (ein Teil, den ein leichteres Kanji braucht, wird auf dessen Level vorgezogen – 言 für 語, markiert
„vorgezogen“), dann Häufigkeit. Je Etappe: neue Bausteine (Teile, die keine Kanji des Pfads sind, ohne Einzelstriche ノ ｜ 丶, Link zur
Bausteine-Seite), Kanji-Zeilen mit Formel „休 = 亻 Mensch + 木 Baum“ (Stufe = Bedeutung), Wörter nur aus schon bekannten Kanji (je
Schreibung einmal), Knöpfe „als Lernkarten“ (Kanji/Wörter, `custom.from`). Antippen öffnet das Kanji-Detail mit Eselsbrücke und Vor/Zurück
im Pfad. Heisig nur als Methode erwähnt, keine Inhalte übernommen.
Statistik ✅ (2026-12-05): vierter Bereich im Dex-Tab (`#/dex/stats`, `src/pages/stats/`), nur aus dem gespeicherten Fortschritt (keine
neue Speicherung, keine Serien/Tagesziele): Antworten + Trefferquote, verschiedene Einträge heute / in 7 Tagen, je Bereich (Kana, Wörter
und Kanji je Bedeutung/Lesung, Grammatik & Sätze) Stufen-Balken über die gesehenen Einträge, „gelernt“, golden, verblasst
(„Zum Auffrischen“), häufigste Verwechslungen, schwierigste Einträge (Fehlerquote, ≥ 4 Antworten, ohne Sätze), Rekorde.
Konjugation ている/Potential/Willensform ✅ (2026-12-05): neue Formen `teiru`/`teimasu`, `pot`, `vol`/`mashou` in
`src/data/conjugation.ts` (ている = て-Regeln + いる, eigene Fortschritts-IDs `conj:teiru:…`; alte Regel-IDs unverändert, Test).
`supports(word, cls, form)` entscheidet, was gefragt wird: ている nicht für ある/居る/要る/Höflichkeitsverben; Potential-/Willensform nur
N5/N4 und nur für Verben, die man absichtlich tut (alle `vt` außer `NOT_VOLITIONAL`, dazu die von Hand geprüften intransitiven in
`VOLITIONAL_VI`, する, 来る; 知る ohne Potential). N3–N1 bekommen diese zwei Formen erst nach einer eigenen Prüfung. Trainer-Gruppen
Verlaufsform/Potentialform/Willensform, 3 neue Erklärkarten (`teiru`, `potential`, `volitional`; Tae Kim: teform, potential, desire).
Potential nur mit られる (食べれる = Umgangssprache, im Setup erklärt).
Bild → Wort ✅ (2026-12-05): Richtung `image` im Vokabel-Quiz (Karte „Bilder-Quiz“ im Wörter-Tab → `#/words/quiz?d=image`, startet
mit dem ganzen Level): Emoji groß, 4 Wörter mit Furigana-Schalter; Pool und falsche Antworten nur aus Wörtern mit Bild (`poolFilter`),
nie zwei mit gleichem Bild; zählt für die Bedeutung. Daten siehe Datenmodell → Bilder. Dazu Richtung `audio-image` „Hören → Bild“
(Wort hören, 4 Emoji im 2×2-Raster; zählt wie alle Hör-Aufgaben für die Lesung). Richtungs-Auswahl als 3×2-Raster (`Segmented columns`).
Kanji-/Wörter-Speed ✅ (2026-12-05): `src/modes/speed-quiz/SpeedQuiz.tsx` (Routen `#/kanji/speed`, `#/words/speed`, Karten im Kanji- und
Wörter-Tab): Level + 15/30/60/120 s, Countdown verdeckt das erste Item, 4 Bedeutungen, Combo-Multiplikator (`multiplier` aus Kana-Speed),
Rekord je Art/Level/Zeit (`speed-quiz:<kind>:n<L>:<s>`), Antworten zählen für den Dex.
Bausteine ✅ (2026-12-05): `#/kanji/parts` (`src/pages/parts/`), Daten `parts.json` aus `build-kanji.ts`: KRADFILE-Ersatz-Kanji
(genau die 22 mit `code` in RADKFILE) → echte Form laut `data-manual/radical-forms.json` (13 per JIS-X-0212-Code dekodiert, 9 per
WWWJDIC-Bild geprüft; 𠆢/𠂉/⺌ bleiben als 个/乞/尚 mit Hinweis „nur der obere Teil“, weil Schriften fehlen könnten); Bedeutungen aus
KANJIDIC2 bzw. Unicode-Radikalnamen, Deutsch in `data-manual/translations/parts-de.json` („~“ = Formbeschreibung). Im Kanji-Detail
öffnen Bausteine, die selbst Kanji sind, das Kanji; alle anderen die Bausteine-Seite.
Eselsbrücke ✅ (2026-12-05): Textfeld im Kanji-Detail (`src/components/Mnemonic.tsx`, Hilfszeile mit den Bausteinen), Anzeige in den
Kanji-Lernkarten bei der Bedeutung. Gespeichert als Einstellung `mnemonic:<Kanji>` = `{ text, at }` → im Backup; `planMerge` nimmt
bei Eselsbrücken die neuere Fassung und vereint die Partikel-Meldungen beider Geräte (sonst gewinnen lokale Einstellungen).
Gist-Sync ✅ (2026-12-05): `src/services/sync.ts` + Einstellungen „Abgleich iPhone ↔ PC“ (`src/pages/SyncSection.tsx`). Pro Gerät ein
klassischer GitHub-Token nur mit „gist“ (Link mit `?scopes=gist` vorbelegt); Ablauf: Gist suchen (Datei `kotodex-sync.json`) bzw.
beim ersten Mal geheim anlegen → laden → `mergeBackup` → vollständigen Stand per PATCH hochladen. Einstellungen mit Präfix `sync.`
(Token, Gist-ID, letzter Abgleich, Auto-Schalter) bleiben lokal: nie im Backup/Gist, beim Zusammenführen/Ersetzen ignoriert.
Optional automatisch beim Öffnen/Zurückkehren (`useAutoSync`, höchstens alle 5 Min., Fehler nur in den Einstellungen). E2E-Suite
`sync` simuliert die GitHub-API per CDP `Fetch`-Interception.
Hör-Rätsel ✅ (2026-12-05): Richtung `audio-kanji` im Vokabel-Quiz (Karte im Kanji-Tab → `#/words/quiz?d=audio-kanji`): nur Wörter mit
Kanji-Schreibung, Optionen ohne Furigana; falsche Antworten bevorzugt mit gemeinsamem Kanji (`sharedKanjiSimilarity`, Pool = Level +
Wörter anderer Level mit gemeinsamem Kanji, `riddlePool`); Homophone nie zusammen (`wordsConflict`: gleiche Kana). Nebenbei behoben:
Setup setzte eine gespeicherte Hör-Richtung zurück, weil die Stimmen-Erkennung asynchron ist.
Lang oder kurz? ✅ (2026-12-05): `src/modes/kana-listen/` (Route `#/kana/listen`, Karte im Kana-Tab): echtes Wort hören, zwischen
Wort und regelbasierter Falle wählen (`traps`: Vokal kürzen/verlängern, っ entfernen/einfügen; die Falle ist oft kein echtes Wort und
wird nie mit Bedeutung gezeigt). Fortschritt je Kontrast `hear:long|short|tsu|no-tsu` (type `grammar`); nach Fehler beide Varianten
anhörbar. Braucht eine japanische Stimme.
Lesesätze ✅ (2026-12-05): `src/modes/reading/` (Route `#/words/read`, Karte im Wörter-Tab). Sätze bis Level X, Filter „nur bekannte
Wörter“ (alle verknüpften Wörter ≥ „gelernt“) / „max. 1 neues“ / „alle“; Furigana „wo nötig“ = nur über Kanji < „sicher“; Wort antippen →
Wörterbuch-Eintrag; Übersetzung aufdecken, „Verstanden“/„Nicht ganz“ (`read:<id>`, gewichtet). Dafür liefert die Satz-Pipeline je Satz
`w` = [Offset, Länge, Wort-ID] aus der B-Zeile. Dabei behoben (wichtig für alle Satz-Modi): Kana-Kopfwörter der B-Zeile wurden mit
Homographen verknüpft (は→羽/はあ, で→出, の→野), reine Grammatik-Einträge zählten mit Wallers Level (と steht in N1) – jetzt gewinnt der
Grammatik-Eintrag mit genau dieser Hauptlesung, und Grammatik-Einträge bestimmen nie das Level und sind keine „unbekannten Wörter“.
Folge: N5 531 / N4 1239 Sätze (vorher 307 / 740); alle N5/N4-Sätze haben Deutsch (1457 von Claude übersetzt). Weitere kaputte
Quellsätze (von den Übersetzungs-Agenten gemeldet) stehen mit Grund in `data-manual/sentences-exclude.json`.
Zahlen & Zeit ✅ (2026-12-05): Engine `src/data/numbers.ts` (Zahlen bis 99.999.999 mit Lautwechseln, Uhrzeit mit ふん/ぷん, Monate,
Tage; alle akzeptierten Varianten, erste = Audio), unregelmäßige Formen per `npm run check:numbers` gegen JMdict geprüft (33/33).
Modus `src/modes/numbers/` (Route `#/words/numbers`, Karte im Wörter-Tab): Lesen (Ziffern → Romaji, großzügiger Vergleich) oder Hören
(→ Ziffern, beliebige Trenner); Fortschritt je Art `num:small|medium|large|time|date`.
Jans Kernpunkt: Es gibt nur Abfragen, aber keinen Modus zum *Lernen* vorher → Lernkarten haben Vorrang.
1. ✅ (2026-12-04) Kleine Sachen: Kana-Speed-Vertipper zählen nicht für den Dex (Punkt 6) + Backup-Import „Zusammenführen“ (Punkt 7, erster Teil).
2. ✅ (2026-12-04, `src/modes/cards/`, Routen `#/kanji/cards` + `#/words/cards`) **Lernkarten** (wie Anki) für Kanji und Wörter: Auswahl N5–N1 (Mehrfachauswahl), Jōyō, Kapitel; Sortierung Häufigkeit/
   Kapitel. Vorderseite nur Kanji bzw. Wort; per Tippen einzeln aufdecken: Bedeutung, Lesung (On/Kun bzw. Kana),
   Beispielwörter; 🔊 Aussprache. Zwei Arten: „Durchblättern“ (kennenlernen, ohne Bewertung) und „Wiederholen“
   (Selbsteinschätzung Nochmal/Gewusst → `recordAnswer`, fließt in Dex-Stufen). Kein „Heute fällig“-Zwang, sondern
   Wiederholen-Auswahl nach Dringlichkeit (Stufe, Pause, Fehlerquote – zentraler Auswahl-Service).
   Umsetzung: Wiederholen = Runde (10/20/50/alle) nach `byUrgency` (selection.ts), „Nochmal“ legt die Karte 4 Plätze
   zurück (`ReviewQueue`). Wörter haben keine Häufigkeitsdaten → Sortierung dort nur Kapitel/Gemischt.
   Nach dem Aufdecken der Lesung zeigt die Wort-Vorderseite Furigana.
3. ✅ (2026-12-04, Kanjidex unter `#/dex/kanji`, Eintrag „Kanji-Übersicht“ im Kanji-Tab) **Kanji-Übersicht im Stil von kanjikana.com/de/kanji/all** (Jans Screenshots: Raster Kanji + Bedeutung, nach Häufigkeit;
   Detail mit Kun/On, JLPT, Radikale, häufige Wörter mit Lesung + Bedeutung, Vor/Zurück). Kanjidex hat Raster + Detail
   schon – ergänzen: Sortierung (Häufigkeit = KANJIDIC2 `freq`, Kapitel, Strichzahl), Auswahl „alle Jōyō“ (die 172 fehlenden
   Jōyō-Kanji über die Pipeline ergänzen: KANJIDIC2 grade ≤ 8 ohne JLPT-Level), Vor/Zurück im Detail, Beispielwörter mit
   markierter Lesung (Punkt 8), Audio (Punkt 9), Knopf „Lernkarten“ startet die aktuelle Auswahl als Karteikarten.
   Geprüft (2026-12-05): 7 häufige Kanji ohne `jlpt_new` (分 的 無 可 身 韓 岡; 分 hat nur `jlpt_old` 4) stehen in keiner von Wallers
   Originallisten – tanos.co.uk gibt es nicht mehr, geprüft am Wayback-Archiv (Stand 2020: 79/166/367/367/1232 Kanji, identisch mit
   unseren Listen). Sie bleiben „nur Jōyō“. Radikal-Ersatzzeichen aus KRADFILE (化 statt 亻) werden noch nicht abgebildet (Punkt 5).
   Nur das Layout ist Vorbild – keine Inhalte von kanjikana übernehmen.
4. ✅ (2026-12-04) Lesung während der Runde ein-/ausblendbar + Audio in den Quizzen (Rest von Punkt 9): Schalter „あ Lesung“
   oben rechts in der Frage-Karte (`ReadingToggle` in `src/components/QuizAudio.tsx`) – Vokabel-Quiz JP→DE/DE→JP (Furigana),
   Kanji-Quiz nur Kanji → Bedeutung (On/Kun unter dem Kanji, Standard aus); Änderung gilt sofort und wird in der Mode-Config
   gespeichert (`onConfigChange`). Bei „Hören → Wort“ nie Furigana (vorher galt dort die Furigana-Einstellung). 🔊 nach der
   Antwort: Lösungsfeld im Vokabel-Quiz, Beispielwörter im Kanji-Lösungsfeld (Wort in Kana, nie das nackte Kanji), Karte des
   gelösten Worts in „Lesung tippen“ und „Kana-Wörter“ (Tastatur bleibt offen). Optional automatisch vorlesen: „Wort vorlesen“
   (Vokabel-Quiz), „Wörter vorlesen“ (Lesung tippen) und „Beispielwort vorlesen“ (Kanji-Quiz: erstes Beispielwort nach jeder
   Antwort), Standard aus.
5. ✅ (2026-12-05, Teile 5a–5c) Verstehen / Grammatik (Jan: Genki kostet Geld → so viel wie möglich in die App). Eigener Tab „Grammatik“ (Jans Wahl,
   2026-12-04; „Wörterbuch“ heißt in der Tab-Leiste „Suche“). Teilschritte:
   **5a ✅ (2026-12-04) Konjugation:** `src/data/conjugation.ts` (Regeln aus JMdict-Wortarten v1/v5*/vk/vs-i/adj-i/adj-ix/adj-na,
   Schreibung behält Kanji, 来る/いい-Sonderfälle; vs-s, vz, v2a-s und „Nomen + する“ bewusst noch nicht), Trainer
   `src/modes/conjugation/` (Route `#/grammar/conj`, Formen ます/ません/ました/ませんでした/ない/た/なかった/て, Adjektive nur kurz +
   て; Eingabe per WordTrainer-Slots; Fortschritt pro Regel als `type: 'grammar'`, gewichtete Auswahl nach Regel),
   Erklärkarten `public/data/grammar.json` (von Claude, `manual`, Beispieltabellen rechnet die Engine aus echten Wörtern
   „Schreibung【Lesung】“, Unit-Test prüft die Referenzen; Tae-Kim-Link je Thema), Seite `#/grammar/t/<id>` mit „Üben“-Preset.
   **5b Satzbau ✅ (2026-12-05):** `npm run data:sentences` (`scripts/build-sentences.ts`) → `sentences-n{L}.json` (≤ 1500 je Level,
   zuerst mit Deutsch, dann kürzere; N5 307 / N4 740 Sätze, nur ~20 % mit deutscher Übersetzung) + `sentences-meta.json`. Nur Sätze mit
   „~“ in der Tanaka-B-Zeile, ohne Problem-Tags, 4–24 Zeichen, ohne Latein/「」. Level = schwerstes Wort (B-Zeile → JMdict-Seq → unsere
   Listen); Wörter außerhalb der Listen: Grammatik-/Ausdrucks-Einträge zählen nicht, sonst Level des schwersten Kanji (JLPT-Kanjilisten),
   unbekannte Kanji → Satz fällt weg. Kacheln = Bunsetsu aus kuromojin-Token mit Typ je Kachel (a/x/m/v/e/o, siehe `Sentence.t`);
   `judgeOrder` lässt andere Reihenfolgen nur ohne Nebensatz („v“) zu (a/x tauschen, m klebt am nächsten Teil). Modus
   `src/modes/sentence-tiles/` (Route `#/grammar/tiles`, ≥ 3 Kacheln, Vorgabe Übersetzung oder Hören, Furigana-Schalter in der Runde,
   Fortschritt je Satz `sent:<id>` als `grammar`).
   **5b Partikel ✅ (2026-12-05):** `src/modes/particles/` (Route `#/grammar/particles`): Lücke = Partikel aus `Sentence.p`
   (を に で が へ から まで, と als 格/並立, の nur 連体化); nie は/も, keine Doppelpartikeln (には, では, への …), keine Tauschpaare als
   Distraktoren (`CONFLICTS` in `plan.ts`: に/へ, に/と, に/から, を/が, を/から, で/から, まで/に, まで/へ, が/の). Fortschritt je
   Partikel `prt:<p>` (Verwechslungen → Distraktoren). Knopf „Passt … hier auch? Melden“ speichert in den Einstellungen
   (`particles.reports`, im Backup) – **bei Gelegenheit Jan nach einem Backup fragen und die Meldungen prüfen** (ggf. Paar in
   `CONFLICTS` ergänzen). Satz-Übersetzungen ✅ (2026-12-05, Jans OK): alle N5/N4-Sätze ohne Tatoeba-Deutsch (843) von Claude aus dem
   Japanischen übersetzt (`data-manual/translations/sentences-de.json`, im Satz `dc: true`, App zeigt „übers.“ + bei „Englisch
   zusätzlich“ die englische Zeile). Kaputte Quellsätze über `data-manual/sentences-exclude.json` (mit Grund). N3–N1 noch englisch.
   **5c Grundlagen ✅ (2026-12-05):** 7 weitere Karten in `grammar.json` – Gruppe `basics` (Drei Schriften, On/Kun, Okurigana &
   Furigana, Lange Vokale/っ/ん, Höflich oder kurz) und `sentences` (Satzbau, Partikeln im Überblick); neue Blocktypen `kanji`
   (Kanji-Daten mit Lesungs-Markierung), `words` (Wörter mit 🔊), `sentences` (Tatoeba-Sätze „Level:ID“, Partikeln markiert);
   `practice: { href, label }` je Karte; der Grammatik-Tab gruppiert nach Grundlagen / Sätze & Partikeln / Formen.
   Download mit Jan abgestimmt (2026-12-04, alles):
   per_language-Exporte unter downloads.tatoeba.org/exports/per_language/: jpn_sentences (3,4 MB), jpn-deu_links (0,4 MB),
   jpn-eng_links (1,5 MB), deu_sentences (12 MB), eng_sentences (25 MB), jpn_transcriptions (Furigana, 4,3 MB) + jpn_indices.tar.bz2
   (Tanaka-B-Zeilen, 2,9 MB; `~` = geprüftes gutes Beispiel). Links-Dateien sind ungefiltert → immer mit den Satzdateien joinen.
   Lizenz CC BY 2.0 FR (Angabe „Tatoeba, tatoeba.org, CC BY 2.0 FR“ + Satz-ID/Link). Tokenizer: `kuromojin` (MIT, aus kuromoji
   Apache-2.0; IPADIC unter NAIST-Lizenz → Hinweis + Disclaimer in LICENSES/Info) nur im Build. IPADIC zerlegt fein (食べ/まし/た)
   → für Kacheln zu Bunsetsu gruppieren. Partikel-Lücken nur, wo die Lösung eindeutig ist (は/が oft beide möglich).
   **5c:** Grundlagen-Ecke (On/Kun, Okurigana …).
   Ursprüngliche Idee: Themen einer Anfänger-Grammatik
   (Partikel, です/だ, い-/な-Adjektive, ます/ない/た/て-Form, ある/いる, か …) als Übungen: **Satzbau-Kacheln**
   (Satz in Teile zerlegt → richtig anordnen; auch als Hör-Variante), **Partikel-Lücken**, **Konjugations-Trainer**
   (regelbasiert aus JMdict-Wortarten). Sätze aus Tatoeba (CC BY 2.0 FR; nur geprüfte/gute Sätze, Übersetzung DE/EN),
   in der Pipeline vorab zerlegt (Tokenizer z. B. kuromoji – Lizenz prüfen), damit offline. Kurze deutsche Erklärkarten
   je Thema von Claude (manuell markiert) + Link „Mehr bei Tae Kim“ (guidetojapanese.org, kostenlos; Lizenz vor
   Übernahme von Inhalten prüfen, vermutlich CC BY-NC-SA). Keine Genki-Inhalte (Texte/Dialoge/Übungen geschützt).
   Freies Satzschreiben erst später (viele richtige Varianten). Dazu die „Grundlagen“-Ecke (On/Kun, Okurigana …).
6. Später: Bausteine + eigene Eselsbrücken (Punkt 5), Sync per Gist (Punkt 7, zweiter Teil). (Datenqualität N3–N1 ✅ 2026-12-04.)
   Ganz zuletzt und optional: Nachzeichnen (Punkt 2) – Jan schreibt digital, Erkennen ist wichtiger als Schreiben.
Nach einem Schritt direkt mit dem nächsten weitermachen; eine frische Claude-Instanz („Mach Schritt N der Roadmap“) nur, wenn der Kontext knapp wird.

**Nächste Schritte (mit Jan besprochen)**
1. ✅ Datenqualität N3–N1 (2026-12-04). (a) `node --max-old-space-size=4096 scripts/scan-mislinks.ts 3 2 1` (429 Verdachtsfälle)
   von Hand durchgesehen: fast alles Waller-Eigenheiten mit trotzdem korrektem Wortpaar; korrigiert 現す, 物理, 小数, 宛
   (`leadSenses`) und 反る (`useSeq` + `kana`). (b) WaDoku-Glossen aller 6760 N3–N1-Wörter mit deutschem WaDoku-Text
   per 8 Subagents gegen das Englische geprüft (nur fremde Glossen: gleich gelesene Wörter wie ペア „Birne“, Namen, Werktitel);
   jeder der 130 Funde gegen die Rohdaten verifiziert (2 verworfen: Ära steht auch im Englischen), dazu bloße Namens-Umschriften
   („Tani“, „Mori“, „Nabe“ – auch in N5/N4). Vor dem Entfernen prüfen, ob der englische Sinn für *diese* Schreibung/Lesung gilt
   (JMdict schränkt Sinne ein: 日陰 „sunlight“ gilt nur für 日影). Eine automatische Umschrift-Regel war zu grob (entfernte
   „Kamera“, „Tennō“, „Nō“, „Taiko“) – Japanologie-Fachbegriffe bleiben. Nach `useSeq` die neuen IDs nachübersetzen.
2. (Optional, ganz hinten) Kana + Kanji nachzeichnen mit KanjiVG (CC BY-SA 3.0): Lizenz in LICENSES/Info, Download vorher kurz
   mit Jan abstimmen (Dateiname, Quelle, Größe).
3. Ideen: Beispielsätze/Lesesätze aus Tatoeba (CC BY 2.0 FR), Konjugations-Trainer (regelbasiert aus
   JMdict-Wortarten, gut testbar), Hör-Modus, Statistik-Seite ohne Streak-Druck, Zahlen/Uhrzeit.
4. Grammatik-Erklärungen nur als `manual` mit Tae-Kim-Verweis; Beispielsätze lieber aus Tatoeba als selbst erfunden.
5. ✅ (2026-12-05, Bausteine-Pfad) Kanji „aufsteigend“ über Bausteine lernen (Jans Idee, 2026-12-03): erst Radikal/Baustein, dann
   Kanji, die ihn enthalten, dann Wörter damit – Prinzip wie Heisigs „Remembering the Kanji“ (Methode ja,
   aber keine Heisig-Schlüsselwörter/Geschichten/Reihenfolge übernehmen – urheberrechtlich geschützt; ebenso
   keine Genki-Inhalte). Daten sind da: `parts` aus KRADFILE (2145 von 2211 Kanji). Achtung: KRADFILE nutzt
   Ersatzzeichen für Radikalformen (z. B. 化 für 亻 bei 休, analog 扎→扌, 汁→氵, 込→⻌) – vor der Anzeige
   auf die echte Radikalform abbilden. Jōyō: 1964 der 2136 Jōyō-Kanji sind in unseren Levels
   (KANJIDIC2 `grade` 1–8), 247 weitere sind Namens-Kanji (grade 9); 172 Jōyō fehlen in Wallers Listen.
   (Bausteine-Seite ✅ 2026-12-05, siehe Roadmap.) Dazu (aus einem Video, das Jan gut fand): Feld „Meine Eselsbrücke“ pro Kanji – Jan schreibt seine Geschichte
   selbst (Heisig-Kern; eigener Inhalt, in IndexedDB + Backup, kein `manual`-Datensatz nötig); Hör-Rätsel
   „Wort hören → richtige Kanji-Schreibweise wählen“; Lesesätze mit Furigana über noch nicht sicheren Kanji.
6. ✅ (2026-12-04) Kana-Speed fairer für den Dex: Vertipper (`given: null`, z. B. „kq“) zählen nur für die Runde
   (Fehlerliste/Trefferquote/Combo, Hinweis im Ergebnis), werden aber nicht an `recordAnswer` gemeldet
   (`KanaTrainer`-Option `recordTypos: false`). Echte Verwechslungen (ツ → „shi“ = シ) zählen weiter.
   Endlos/Schwächen-Training unverändert.
7. Fortschritt zwischen iPhone und PC (Jans Wunsch, 2026-12-03): ✅ Backup-Import „Zusammenführen“ (2026-12-04,
   `planMerge`/`mergeBackup` in `services/backup.ts`: pro Item gewinnt das spätere `lastSeen` als ganzer Datensatz,
   `bestStreak` = Maximum, Rekorde = höherer Score, lokale Einstellungen bleiben). Offen: optional automatischer
   Abgleich über ein geheimes GitHub-Gist (Token nur mit gist-Recht, pro Gerät eingetragen) – kann `planMerge` nutzen.
   PC nutzt https://janjetzorowski.github.io/kotodex/ (nicht localhost:4173 = Testserver).
8. ✅ (2026-12-04, mit Schritt 3) Lesungen bei Beispielwörtern markieren (Jans Wunsch, 2026-12-04): im Kanji-Detail zeigen, welche Lesung ein
   Beispielwort nutzt (大学 → ダイ, 大切 → タイ, 大きい → おお), und im Kanji-Quiz „On“/„Kun“ beschriften statt nur
   „On / Kun“ mit Schrägstrich. Braucht eine Kanji↔Lesung-Zuordnung pro Wort: Datensatz JmdictFurigana
   (github.com/Doublevil/JmdictFurigana) – Lizenz vor Einbindung prüfen (vermutlich CC BY-SA wie JMdict), dann
   LICENSES.md + Info-Seite. Sonderlesungen ganzer Wörter (大人 = おとな) als solche kennzeichnen.
   Hinweis: `src/pages/dictionary/furigana.ts` (alignFurigana) teilt schon Okurigana-Fälle (大きい → 大=おお) ohne
   Zusatzdaten; JmdictFurigana braucht es nur für Komposita (大学 → 大=だい, 学=がく).
9. ✅ (2026-12-04, Roadmap-Schritt 4) Anhören + Lesung einblenden, wo es nichts verrät (Jans Wunsch, 2026-12-04): Audio-Knopf ergänzen, wo er fehlt –
   Kanji-Detail (Lesungen + Beispielwörter; ✅ mit Schritt 3), Kanji-Quiz und „Lesung tippen“ jeweils erst nach der Antwort. Bei Kanji
   die Lesungen/Beispielwörter vorlesen, nicht das nackte Zeichen (TTS rät sonst irgendeine Lesung). Schalter
   „Lesung zeigen“ auch während der Runde umschaltbar (bisher nur im Setup des Wörter-Quiz), z. B. Furigana im
   Wörter-Quiz und On/Kun unter dem Kanji bei Kanji → Bedeutung. Nie in Modi, in denen die Lesung die Antwort ist
   (Lesung tippen, Kanji → Lesung, Hören).

**Stolpersteine**
- iOS: Tastatur öffnet nur bei `focus()` direkt im Tap → ein dauerhaftes verstecktes Input (`useKanaInput`).
- ん: „n“ wird sofort akzeptiert, ein zweites „n“ (nn) wird beim nächsten Zeichen verschluckt (Trainer + Wort-Engine).
- Dexie-liveQuery sieht direkte IndexedDB-Schreibzugriffe nicht (in Tests nach dem Seeden neu laden).
- JSX schluckt Zeilenumbrüche zwischen `{…}` und Text → `{' '}`.
- Regex in Shell-Heredocs/`node -e`/Template-Strings verliert gern Backslashes – lieber Dateien mit dem Write-Tool schreiben.
- `node -e "…${x}…"` in Bash: die Shell ersetzt `${…}` – Code mit Template-Strings in Dateien schreiben.
- Python unter Windows schreibt im Textmodus CRLF → beim Schreiben `open(p, 'w', encoding='utf-8', newline='')` nehmen.
- Write/Edit-Tool machen aus Backslash-u-Escapes (Unicode) echte Zeichen (in Regex-Klassen harmlos, aber unlesbar) – vorhandene Helfer wie
  `plain()` nutzen oder die Zeichen direkt schreiben (`[ァ-ヶ]`).
