import { useEffect } from 'preact/hooks';
import { UpdateBanner } from './components/UpdateBanner';
import { CardsPage } from './modes/cards/Cards';
import { ConjugationPage } from './modes/conjugation/Conjugation';
import { SentenceTilesPage } from './modes/sentence-tiles/SentenceTiles';
import { ParticlesPage } from './modes/particles/Particles';
import { GrammarTab } from './pages/grammar/GrammarTab';
import { PartsPage } from './pages/parts/PartsPage';
import { PathPage } from './pages/path/PathPage';
import { setSoundEnabled } from './lib/sound';
import { useRoute } from './lib/router';
import { KanaEndlessPage } from './modes/kana-endless/KanaEndless';
import { KanaSpeedPage } from './modes/kana-speed/KanaSpeed';
import { WeakTrainingPage } from './modes/kana-weak/WeakTraining';
import { KanaWordsPage } from './modes/kana-words/KanaWords';
import { KanaListenPage } from './modes/kana-listen/KanaListen';
import { DexTab } from './pages/DexTab';
import { KanjiTab } from './pages/KanjiTab';
import { KanjiQuizPage } from './modes/kanji-quiz/KanjiQuiz';
import { WordsTab } from './pages/WordsTab';
import { WordsQuizPage } from './modes/words-quiz/WordsQuiz';
import { WordsReadingPage } from './modes/words-reading/WordsReading';
import { ReadingPage } from './modes/reading/Reading';
import { NumbersPage } from './modes/numbers/NumbersPage';
import { SpeedQuizPage } from './modes/speed-quiz/SpeedQuiz';
import { DictionaryPage } from './pages/dictionary/Dictionary';
import { KanaTab } from './pages/KanaTab';
import { MoreTab } from './pages/MoreTab';
import { useSettings } from './services/settings';
import { useAutoSync } from './lib/useAutoSync';

const TABS = [
  { path: '/kana', label: 'Kana', icon: 'あ' },
  { path: '/words', label: 'Wörter', icon: '語' },
  { path: '/kanji', label: 'Kanji', icon: '字' },
  { path: '/grammar', label: 'Grammatik', icon: '文' },
  { path: '/dex', label: 'Dex', icon: '図' },
  { path: '/dict', label: 'Suche', icon: '辞' },
  { path: '/more', label: 'Mehr', icon: '⋯' },
];

/** Routes that take the whole screen (no tab bar), e.g. running games. */
const FULLSCREEN = ['/kana/speed', '/kana/endless', '/kana/weak', '/kana/words', '/kana/listen', '/words/quiz', '/words/reading', '/words/read', '/words/numbers', '/words/speed', '/kanji/speed', '/words/cards', '/kanji/quiz', '/kanji/cards', '/grammar/conj', '/grammar/tiles', '/grammar/particles'];

function Page({ route }: { route: string }) {
  const path = route.split('?')[0];
  if (path === '/kana/speed') return <KanaSpeedPage />;
  if (path === '/kana/endless') return <KanaEndlessPage />;
  if (path === '/kana/weak') return <WeakTrainingPage route={route} />;
  if (path === '/kana/words') return <KanaWordsPage />;
  if (path === '/kana/listen') return <KanaListenPage />;
  if (path === '/words/quiz') return <WordsQuizPage route={route} />;
  if (path === '/words/reading') return <WordsReadingPage />;
  if (path === '/words/read') return <ReadingPage />;
  if (path === '/words/numbers') return <NumbersPage />;
  if (path === '/words/speed') return <SpeedQuizPage kind="word" />;
  if (path === '/kanji/speed') return <SpeedQuizPage kind="kanji" />;
  if (path === '/kanji/quiz') return <KanjiQuizPage />;
  if (path === '/kanji/cards') return <CardsPage kind="kanji" />;
  if (path === '/words/cards') return <CardsPage kind="word" />;
  if (path === '/kanji/parts') return <PartsPage route={route} />;
  if (path === '/kanji/path') return <PathPage />;
  if (path === '/grammar/conj') return <ConjugationPage route={route} />;
  if (path === '/grammar/tiles') return <SentenceTilesPage />;
  if (path === '/grammar/particles') return <ParticlesPage />;
  if (route.startsWith('/kana')) return <KanaTab />;
  if (route.startsWith('/words')) return <WordsTab />;
  if (route.startsWith('/kanji')) return <KanjiTab />;
  if (route.startsWith('/grammar')) return <GrammarTab route={route} />;
  if (route.startsWith('/dex')) return <DexTab route={route} />;
  if (route.startsWith('/dict')) return <DictionaryPage />;
  if (route.startsWith('/more')) return <MoreTab route={route} />;
  return <KanaTab />;
}

export function App() {
  const route = useRoute();
  const settings = useSettings();
  useAutoSync();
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
