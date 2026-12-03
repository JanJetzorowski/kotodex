import { useEffect } from 'preact/hooks';
import { UpdateBanner } from './components/UpdateBanner';
import { setSoundEnabled } from './lib/sound';
import { useRoute } from './lib/router';
import { KanaEndlessPage } from './modes/kana-endless/KanaEndless';
import { KanaSpeedPage } from './modes/kana-speed/KanaSpeed';
import { WeakTrainingPage } from './modes/kana-weak/WeakTraining';
import { KanaWordsPage } from './modes/kana-words/KanaWords';
import { ComingSoon } from './pages/ComingSoon';
import { DexTab } from './pages/DexTab';
import { WordsTab } from './pages/WordsTab';
import { WordsQuizPage } from './modes/words-quiz/WordsQuiz';
import { WordsReadingPage } from './modes/words-reading/WordsReading';
import { DictionaryPage } from './pages/dictionary/Dictionary';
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
const FULLSCREEN = ['/kana/speed', '/kana/endless', '/kana/weak', '/kana/words', '/words/quiz', '/words/reading'];

function Page({ route }: { route: string }) {
  const path = route.split('?')[0];
  if (path === '/kana/speed') return <KanaSpeedPage />;
  if (path === '/kana/endless') return <KanaEndlessPage />;
  if (path === '/kana/weak') return <WeakTrainingPage route={route} />;
  if (path === '/kana/words') return <KanaWordsPage />;
  if (path === '/words/quiz') return <WordsQuizPage />;
  if (path === '/words/reading') return <WordsReadingPage />;
  if (route.startsWith('/kana')) return <KanaTab />;
  if (route.startsWith('/words')) return <WordsTab />;
  if (route.startsWith('/kanji')) {
    return <ComingSoon title="Kanji" items={['Bedeutung → Kanji', 'Kanji-Wort → Lesung tippen', 'Ähnliche Kanji unterscheiden', 'Aus Bausteinen zusammensetzen']} />;
  }
  if (route.startsWith('/dex')) return <DexTab route={route} />;
  if (route.startsWith('/dict')) return <DictionaryPage />;
  if (route.startsWith('/more')) return <MoreTab route={route} />;
  return <KanaTab />;
}

export function App() {
  const route = useRoute();
  const settings = useSettings();
  useEffect(() => setSoundEnabled(settings.sound), [settings.sound]);
  useEffect(() => window.scrollTo(0, 0), [route]);

  const fullscreen = FULLSCREEN.includes(route.split('?')[0]);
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
