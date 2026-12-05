// Bausteine: learn kanji "bottom-up" – first the component (radical), then the kanji that contain it.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Sheet, SheetClose } from '../../components/Sheet';
import { ErrorBox, Loading, PageHeader, Segmented } from '../../components/ui';
import { loadAllKanji } from '../../data/kanji';
import { kanjiMeaningDe, kanjiMeaningEn } from '../../data/kanjiMeaning';
import { loadParts, partHref, type Part } from '../../data/parts';
import { navigate } from '../../lib/router';
import { useAsync } from '../../lib/useAsync';
import { getValue, setValue } from '../../services/settings';
import type { Kanji } from '../../types';
import { storageKey, type CardsConfig } from '../../modes/cards/config';

type PartsScope = 5 | 4 | 3 | 2 | 1 | 'all';
const PREFS_KEY = 'parts.prefs';

export function PartsPage({ route }: { route: string }) {
  const data = useAsync(async () => {
    const [parts, kanji] = await Promise.all([loadParts(), loadAllKanji()]);
    return { parts, kanji: kanji.kanji };
  }, []);
  if (data.status === 'loading') return <Loading />;
  if (data.status === 'error') return <ErrorBox error={data.error} />;
  return <Parts parts={data.value.parts} kanji={data.value.kanji} open={new URLSearchParams(route.split('?')[1] ?? '').get('p')} />;
}

const meaningOf = (p: Part) => p.de ?? p.en;

function Parts({ parts, kanji, open }: { parts: Part[]; kanji: Kanji[]; open: string | null }) {
  const [scope, setScope] = useState<PartsScope>(5);
  useEffect(() => { getValue<PartsScope>(PREFS_KEY, 5).then(setScope); }, []);
  const byChar = useMemo(() => new Map(kanji.map((k) => [k.char, k])), [kanji]);
  const inScope = (ch: string) => {
    const k = byChar.get(ch);
    return !!k && (scope === 'all' || k.jlpt === scope);
  };
  const list = parts
    .map((p) => ({ p, ks: p.k.filter(inScope) }))
    .filter((x) => x.ks.length > 0)
    .sort((a, b) => b.ks.length - a.ks.length || (a.p.s ?? 99) - (b.p.s ?? 99));
  const openPart = open ? parts.find((p) => p.g === open) : undefined;

  return (
    <>
      <PageHeader title="Bausteine" subtitle="Kanji aus Teilen verstehen – erst der Baustein, dann die Kanji damit." onBack={() => navigate('/kanji')} />
      <div class="card stack">
        <Segmented<PartsScope>
          label="Kanji aus"
          options={[5, 4, 3, 2, 1].map((l) => ({ value: l as PartsScope, label: `N${l}` })).concat([{ value: 'all', label: 'Alle' }])}
          value={scope}
          onChange={(v) => { setScope(v); void setValue(PREFS_KEY, v); }}
        />
      </div>
      <p class="small muted parts-intro">
        {list.length} Bausteine, die häufigsten zuerst. Die Zahl sagt, in wie vielen Kanji {scope === 'all' ? '' : `aus N${scope} `}der Baustein steckt.
      </p>
      <div class="parts-grid">
        {list.map(({ p, ks }) => (
          <button key={p.g} class="part-tile" data-part={p.g} onClick={() => navigate(partHref(p.g))}>
            <span class="part-glyph jp" lang="ja">{p.g}</span>
            <span class="part-meaning">{meaningOf(p) ?? p.note ?? ''}</span>
            <span class="part-count">{ks.length}</span>
          </button>
        ))}
      </div>
      {openPart && (
        <PartDetail
          p={openPart}
          kanji={openPart.k.map((c) => byChar.get(c)).filter((k): k is Kanji => !!k)}
          scope={scope}
          onClose={() => navigate('/kanji/parts')}
        />
      )}
      <p class="small muted grammar-note">
        Bausteine nach KRADFILE (EDRDG). Wo die Datei ein Ersatz-Kanji nutzt (化 für 亻), zeigt kotodex die echte Form.
        Bedeutungen aus KANJIDIC2 bzw. den Unicode-Radikalnamen, ins Deutsche übersetzt.
      </p>
    </>
  );
}

function PartDetail({ p, kanji, scope, onClose }: { p: Part; kanji: Kanji[]; scope: PartsScope; onClose: () => void }) {
  const inScope = kanji.filter((k) => scope === 'all' || k.jlpt === scope);
  const others = kanji.filter((k) => !inScope.includes(k));
  const shown = inScope.length ? inScope : kanji;

  async function cards(list: Kanji[]) {
    const stored = await getValue<Partial<CardsConfig>>(storageKey('kanji'), {});
    const label = `Baustein ${p.g}${scope === 'all' ? '' : ` · N${scope}`}`;
    await setValue(storageKey('kanji'), { ...stored, source: 'custom', custom: { label, ids: list.map((k) => k.id) } } satisfies Partial<CardsConfig>);
    navigate('/kanji/cards');
  }

  return (
    <Sheet label={`Baustein ${p.g}`} onClose={onClose}>
      <div class="detail-head">
        <span class="detail-char part-detail-glyph jp" lang="ja">{p.g}</span>
        <div class="detail-title">
          <strong>{p.de ?? (p.en ? <><span class="tag-en">EN</span>{p.en}</> : 'Form ohne eigene Bedeutung')}</strong>
          <span class="muted small">{[p.note, p.s ? `${p.s} Striche` : null, `in ${kanji.length} Kanji`].filter(Boolean).join(' · ')}</span>
        </div>
        <SheetClose onClose={onClose} />
      </div>
      {p.de && p.en && <p class="small muted"><span class="tag-en">EN</span>{p.en}</p>}
      {p.sub && p.sub.some((s) => s !== p.g) && (
        <p class="small muted">In den Quelldaten steht dafür das Kanji {p.sub.join(', ')}, weil der Zeichensatz die Form allein nicht kennt.</p>
      )}
      {p.kanji && <p class="small"><a href={`#/dex/kanji?k=${encodeURIComponent(p.g)}`}>{p.g} ist auch selbst ein Kanji →</a></p>}

      <h3 class="sub-title">{inScope.length ? `Kanji${scope === 'all' ? '' : ` aus N${scope}`} mit diesem Baustein (${inScope.length})` : `Kanji mit diesem Baustein (${kanji.length})`}</h3>
      <KanjiGrid list={shown} />
      <button class="btn btn-primary part-cards-btn" onClick={() => cards(shown)}>Diese {shown.length} als Lernkarten</button>
      {inScope.length > 0 && others.length > 0 && (
        <details class="part-more">
          <summary>{others.length} weitere in anderen Levels</summary>
          <KanjiGrid list={others} />
        </details>
      )}
    </Sheet>
  );
}

function KanjiGrid({ list }: { list: Kanji[] }) {
  return (
    <div class="part-kanji">
      {list.map((k) => (
        <a key={k.id} class="part-kanji-tile" href={`#/dex/kanji?k=${encodeURIComponent(k.char)}`} data-kanji={k.char}>
          <span class="jp" lang="ja">{k.char}</span>
          <small>{kanjiMeaningDe(k) ?? kanjiMeaningEn(k)}</small>
          {k.jlpt && <small class="part-kanji-level">N{k.jlpt}</small>}
        </a>
      ))}
    </div>
  );
}
