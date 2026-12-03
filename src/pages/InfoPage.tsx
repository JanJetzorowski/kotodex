import { Section } from '../components/ui';
import { getJapaneseVoices } from '../lib/speech';
import { useAsync } from '../lib/useAsync';

interface Source { name: string; use: string; license: string; url: string; licenseUrl?: string; }

const SOFTWARE: Source[] = [
  { name: 'Preact', use: 'Oberfläche', license: 'MIT', url: 'https://preactjs.com/' },
  { name: 'Dexie.js', use: 'Lokale Datenbank (IndexedDB)', license: 'Apache-2.0', url: 'https://dexie.org/' },
  { name: 'WanaKana', use: 'Romaji → Kana', license: 'MIT', url: 'https://wanakana.com/' },
  { name: 'Workbox (über vite-plugin-pwa)', use: 'Offline-Modus (Service Worker)', license: 'MIT', url: 'https://developer.chrome.com/docs/workbox' },
  { name: 'Vite', use: 'Build-Werkzeug', license: 'MIT', url: 'https://vite.dev/' },
];

const PLANNED: Source[] = [
  { name: 'JMdict / KANJIDIC2 (EDRDG) über jmdict-simplified', use: 'Wörterbuch, Kanji-Infos (deutsche Bedeutungen aus WaDokuJT)', license: 'CC BY-SA 4.0', url: 'https://www.edrdg.org/', licenseUrl: 'https://www.edrdg.org/edrdg/licence.html' },
  { name: 'JLPT-Listen von Jonathan Waller', use: 'Einteilung N5–N1 (inoffiziell)', license: 'CC BY', url: 'http://www.tanos.co.uk/jlpt/' },
  { name: 'Tatoeba', use: 'Beispielsätze', license: 'CC BY 2.0 FR', url: 'https://tatoeba.org/' },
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
        <h3 class="sub-title">Software</h3>
        <SourceList items={SOFTWARE} />
        <h3 class="sub-title">Geplante Datenquellen</h3>
        <p class="small muted">Noch nicht enthalten. Sobald sie eingebunden sind, stehen sie hier mit vollständiger Quellenangabe.</p>
        <SourceList items={PLANNED} />
      </Section>
    </>
  );
}
