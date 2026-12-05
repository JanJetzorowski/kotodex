import { Section } from '../components/ui';
import { loadWordsMeta } from '../data/words';
import { getJapaneseVoices } from '../lib/speech';
import { useAsync } from '../lib/useAsync';

interface Source { name: string; use: string; license: string; url: string; licenseUrl?: string; }

const SOFTWARE: Source[] = [
  { name: 'Preact', use: 'Oberfläche', license: 'MIT', url: 'https://preactjs.com/' },
  { name: 'Dexie.js', use: 'Lokale Datenbank (IndexedDB)', license: 'Apache-2.0', url: 'https://dexie.org/' },
  { name: 'WanaKana', use: 'Romaji → Kana', license: 'MIT', url: 'https://wanakana.com/' },
  { name: 'Workbox (über vite-plugin-pwa)', use: 'Offline-Modus (Service Worker)', license: 'MIT', url: 'https://developer.chrome.com/docs/workbox' },
  { name: 'Vite', use: 'Build-Werkzeug', license: 'MIT', url: 'https://vite.dev/' },
  { name: 'kuromojin + IPADIC (NAIST)', use: 'Zerlegt die Beispielsätze beim Erstellen der Daten in Kacheln (nicht in der App enthalten)', license: 'MIT / Apache-2.0, IPADIC: NAIST-Lizenz', url: 'https://github.com/textlint/kuromojin' },
];

const DATA: Source[] = [
  { name: 'JMdict (EDRDG)', use: 'Wörterbuch: Schreibungen, Lesungen, Bedeutungen (deutsch aus WaDokuJT, englisch)', license: 'CC BY-SA 4.0', url: 'https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project', licenseUrl: 'https://www.edrdg.org/edrdg/licence.html' },
  { name: 'jmdict-simplified (scriptin)', use: 'JMdict im JSON-Format', license: 'CC BY-SA 4.0', url: 'https://github.com/scriptin/jmdict-simplified' },
  { name: 'JLPT-Listen von Jonathan Waller', use: 'Einteilung N5–N1 (inoffiziell)', license: 'CC BY', url: 'http://www.tanos.co.uk/jlpt/' },
  { name: 'yomitan-jlpt-vocab (stephenmk)', use: 'Wallers Listen mit JMdict-IDs', license: 'CC BY-SA 4.0', url: 'https://github.com/stephenmk/yomitan-jlpt-vocab' },
  { name: 'KANJIDIC2 (EDRDG)', use: 'Kanji: Lesungen, Bedeutungen (englisch), Strichzahl, Häufigkeit', license: 'CC BY-SA 4.0', url: 'https://www.edrdg.org/wiki/index.php/KANJIDIC_Project', licenseUrl: 'https://www.edrdg.org/edrdg/licence.html' },
  { name: 'KRADFILE / RADKFILE (EDRDG)', use: 'Bausteine der Kanji (Ersatz-Kanji wie 化 durch die echte Form 亻 ersetzt; Bedeutungen ins Deutsche übersetzt)', license: 'CC BY-SA 4.0', url: 'https://www.edrdg.org/krad/kradinf.html', licenseUrl: 'https://www.edrdg.org/edrdg/licence.html' },
  { name: 'kanji-data (David Gouveia)', use: 'Wallers JLPT-Kanji-Level (nur dieses Feld; keine WaniKani-Inhalte)', license: 'MIT', url: 'https://github.com/davidluzgouveia/kanji-data' },
  { name: 'JmdictFurigana (Doublevil)', use: 'Welche Lesung ein Kanji in einem Beispielwort hat (大学 → ダイ)', license: 'CC BY-SA', url: 'https://github.com/Doublevil/JmdictFurigana' },
  { name: 'Tatoeba', use: 'Beispielsätze mit deutscher/englischer Übersetzung und Furigana (nur geprüfte Sätze; Satz-ID bleibt erhalten). Wo Tatoeba kein Deutsch hat, hat Claude übersetzt (markiert „übers.“)', license: 'CC BY 2.0 FR', url: 'https://tatoeba.org/', licenseUrl: 'https://creativecommons.org/licenses/by/2.0/fr/' },
];

const PLANNED: Source[] = [
  { name: 'KanjiVG', use: 'Strichfolge', license: 'CC BY-SA 3.0', url: 'https://kanjivg.tagaini.net/' },
];

function SourceList({ items }: { items: Source[] }) {
  return (
    <ul class="source-list">
      {items.map((s) => (
        <li key={s.name}>
          <a href={s.url} target="_blank" rel="noopener noreferrer">{s.name}</a>
          <span class="muted"> – {s.use}</span>
          <span class="pill">{s.licenseUrl ? <a href={s.licenseUrl} target="_blank" rel="noopener noreferrer">{s.license}</a> : s.license}</span>
        </li>
      ))}
    </ul>
  );
}

export function InfoPage() {
  const voices = useAsync(() => getJapaneseVoices(), []);
  const meta = useAsync(loadWordsMeta, []);

  return (
    <>
      <Section title="Über kotodex">
        <p class="small">
          Japanisch lernen wie im Arcade-Trainer: freie Modi, endlos spielen, Rekorde jagen, Dex füllen.
          Privates, nicht-kommerzielles Projekt. Kein Konto, keine Werbung, kein Tracking – alle Daten bleiben auf deinem Gerät.
        </p>
      </Section>

      <Section title="Als App installieren (iPhone)">
        <ol class="plain-list numbered small">
          <li>Seite in <strong>Safari</strong> öffnen.</li>
          <li>Teilen-Symbol antippen → <strong>„Zum Home-Bildschirm“</strong>.</li>
          <li>kotodex ab jetzt über das Icon starten. Nach dem ersten Laden funktioniert alles offline.</li>
        </ol>
        <p class="small muted">Wichtig: Nur als Home-Bildschirm-App bleiben deine Daten auf iOS dauerhaft erhalten. Trotzdem ab und zu ein Backup in den Einstellungen machen.</p>
      </Section>

      <Section title="Aussprache (Audio)">
        <p class="small">
          Japanische Stimme auf diesem Gerät:{' '}
          {voices.status === 'loading' ? 'wird geprüft …' : voices.status === 'ok' && voices.value.length > 0
            ? <strong class="text-good">✓ verfügbar ({voices.value[0].name})</strong>
            : <strong class="text-bad">nicht gefunden – Audio-Knöpfe werden ausgeblendet</strong>}
        </p>
        <p class="small muted">
          iPhone: Einstellungen → Bedienungshilfen → Gesprochene Inhalte → Stimmen → Japanisch → eine Stimme laden.
          Danach funktioniert die Aussprache auch offline. Windows: Einstellungen → Zeit und Sprache → Sprache → Japanisch hinzufügen (mit Sprachausgabe).
        </p>
      </Section>

      <Section title="Quellen & Lizenzen">
        <p class="small"><strong>Kana-Tabelle:</strong> eigene Zusammenstellung (Hepburn-Umschrift mit gängigen Varianten).</p>
        <p class="small">
          <strong>Bilder-Quiz:</strong> Die Bilder sind Emoji aus der Systemschrift deines Geräts; welches Emoji zu welchem Wort passt,
          hat Claude ausgewählt (nur eindeutig zeichenbare Wörter, Datei images.json).
        </p>
        <p class="small">
          <strong>Grammatik:</strong> Erklärungen von Claude geschrieben (zum Prüfen markiert); die Beispielformen berechnet die App
          regelbasiert aus den JMdict-Wortarten. Jedes Thema verlinkt auf{' '}
          <a href="https://guidetojapanese.org/learn/grammar" target="_blank" rel="noopener noreferrer">Tae Kims Guide to Learning Japanese</a>{' '}
          (CC BY-NC-SA 3.0 US) – nur verlinkt, keine Inhalte übernommen.
        </p>
        <h3 class="sub-title">Daten</h3>
        <SourceList items={DATA} />
        <p class="small">
          This publication has included material from the JMdict (EDICT, etc.), KANJIDIC2 and KRADFILE dictionary files in accordance
          with the licence provisions of the Electronic Dictionaries Research Group. See <a href="https://www.edrdg.org/" target="_blank" rel="noopener noreferrer">edrdg.org</a>.
        </p>
        <p class="small muted">
          Die Wörterbuchdaten sind gekürzt und umgewandelt (nur JLPT-Wörter, ausgewählte Bedeutungen); einige offensichtlich
          vertauschte deutsche Glossen wurden entfernt (markiert, siehe data-manual/overrides.json im Projekt). Die abgeleiteten
          Datendateien stehen ebenfalls unter CC BY-SA 4.0.
          {meta.status === 'ok' && <> Stand: JMdict {meta.value.jmdict.version} vom {new Date(meta.value.jmdict.dictDate).toLocaleDateString('de-DE')}.</>}
        </p>
        <h3 class="sub-title">Software</h3>
        <SourceList items={SOFTWARE} />
        <h3 class="sub-title">Geplante Datenquellen</h3>
        <p class="small muted">Noch nicht enthalten. Sobald sie eingebunden sind, stehen sie hier mit vollständiger Quellenangabe.</p>
        <SourceList items={PLANNED} />
      </Section>
    </>
  );
}
