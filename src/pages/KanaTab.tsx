import { PageHeader } from '../components/ui';

interface ModeCard { title: string; text: string; icon: string; href?: string; }

const MODES: ModeCard[] = [
  { title: 'Kana-Speed', text: 'Gegen die Uhr: Zeichen sehen, Romaji tippen. Combo halten, Rekord knacken.', icon: '速', href: '#/kana/speed' },
  { title: 'Kana-Endlos', text: 'Ohne Timer: Zeichen sehen, Romaji tippen – so lange du willst. Schwierige Zeichen kommen öfter.', icon: '∞', href: '#/kana/endless' },
  { title: 'Kana-Wörter', text: 'Echte N5-Wörter in Kana lesen und tippen – danach siehst du Bedeutung und Kanji.', icon: '読', href: '#/kana/words' },
  { title: 'Lang oder kurz?', text: 'Hören: おばさん oder おばあさん, きて oder きって? Lange Vokale und kleines っ unterscheiden.', icon: '聞', href: '#/kana/listen' },
  { title: 'Schwächen-Training', text: 'Deine Problemzeichen gezielt abarbeiten oder Verwechsler wie ツ ↔ シ auseinanderhalten.', icon: '弱', href: '#/kana/weak' },
];

export function KanaTab() {
  return (
    <>
      <PageHeader title="Kana" subtitle="Hiragana & Katakana – frei spielen, so lange du willst." />
      <div class="mode-list">
        {MODES.map((m) =>
          m.href ? (
            <a key={m.title} class="mode-card" href={m.href}>
              <span class="mode-icon" aria-hidden="true">{m.icon}</span>
              <span class="mode-text"><strong>{m.title}</strong><span>{m.text}</span></span>
              <span class="chevron" aria-hidden="true">›</span>
            </a>
          ) : (
            <div key={m.title} class="mode-card disabled" aria-disabled="true">
              <span class="mode-icon" aria-hidden="true">{m.icon}</span>
              <span class="mode-text"><strong>{m.title} <span class="pill">bald</span></strong><span>{m.text}</span></span>
            </div>
          ),
        )}
      </div>
    </>
  );
}
