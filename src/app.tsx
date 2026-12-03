import { useEffect } from 'preact/hooks';
import { UpdateBanner } from './components/UpdateBanner';
import { setSoundEnabled } from './lib/sound';
import { useRoute } from './lib/router';
import { KanaEndlessPage } from './modes/kana-endless/KanaEndless';
import { KanaSpeedPage } from './modes/kana-speed/KanaSpeed';
import { ComingSoon } from './pages/ComingSoon';
import { KanaTab } from './pages/KanaTab';
import { MoreTab } from './pages/MoreTab';
import { useSettings } from './services/settings';

const TABS = [
  { path: '/kana', label: 'Kana', icon: 'あ' },
  { path: '/words', label: 'Wörter', icon: '語' },
  { path: '/kanji', label: 'Kanji', icon: '字' },
  { path: '/dex', label: 'Dex', icon: '図' },
  { path: '/dict', label: 'Wörterbuch', icon: '辞' },
  { path: '/more', label: 'Mehr', icon: '⋯' },
];

/** Routes that take the whole screen (no tab bar), e.g. running games. */
const FULLSCREEN = ['/kana/speed', '/kana/endless'];

function Page({ route }: { route: string }) {
  if (route === '/kana/speed') return <KanaSpeedPage />;
  if (route === '/kana/endless') return <KanaEndlessPage />;
  if (route.startsWith('/kana')) return <KanaTab />;
  if (route.startsWith('/words')) {
    return <ComingSoon title="Wörter" items={['Bild → Wort (4 Optionen)', 'Wort ↔ Bedeutung', 'Hören → Wort', 'Lesung tippen']} />;
  }
  if (route.startsWith('/kanji')) {
    return <ComingSoon title="Kanji" items={['Bedeutung → Kanji', 'Kanji-Wort → Lesung tippen', 'Ähnliche Kanji unterscheiden', 'Aus Bausteinen zusammensetzen']} />;
  }
  if (route.startsWith('/dex')) {
    return <ComingSoon title="Dex" items={['Kanadex: Kana-Tabelle mit deinen Dex-Stufen', 'Fehler-Heatmap und Verwechslungen', 'Später: Kanjidex und Wörterdex']} note="Dein Fortschritt aus Kana-Speed wird schon jetzt gespeichert." />;
  }
  if (route.startsWith('/dict')) {
    return <ComingSoon title="Wörterbuch" items={['Suche über Romaji, Kana, Kanji, Deutsch und Englisch', 'Lesung, Bedeutungen, JLPT-Level, Audio', 'Start mit N5']} />;
  }
  if (route.startsWith('/more')) return <MoreTab route={route} />;
  return <KanaTab />;
}

export function App() {
  const route = useRoute();
  const settings = useSettings();
  useEffect(() => setSoundEnabled(settings.sound), [settings.sound]);
  useEffect(() => window.scrollTo(0, 0), [route]);

  const fullscreen = FULLSCREEN.includes(route);
  const activeTab = TABS.find((t) => route.startsWith(t.path))?.path;

  return (
    <div class={`app ${fullscreen ? 'fullscreen' : ''}`}>
      <UpdateBanner />
      <main class="content">
        <Page route={route} />
      </main>
      {!fullscreen && (
        <nav class="tabbar" aria-label="Hauptnavigation">
          {TABS.map((t) => (
            <a key={t.path} href={`#${t.path}`} class="tab" aria-current={activeTab === t.path ? 'page' : undefined}>
              <span class="tab-icon" aria-hidden="true">{t.icon}</span>
              <span class="tab-label">{t.label}</span>
            </a>
          ))}
        </nav>
      )}
    </div>
  );
}
