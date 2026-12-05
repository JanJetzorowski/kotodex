// Statistik: what you can already do – from the stored progress, without streaks or daily goals.
import { useMemo } from 'preact/hooks';
import { ErrorBox, Loading } from '../../components/ui';
import { loadKana } from '../../data/kana';
import { loadAllKanji } from '../../data/kanji';
import { loadAllWords } from '../../data/words';
import { db, type Highscore } from '../../db';
import { useAsync } from '../../lib/useAsync';
import { useLiveQuery } from '../../lib/useLiveQuery';
import { splitProgressId } from '../../services/progress';
import type { Progress } from '../../types';
import { percent, relativeDay, STAGE_NAMES } from '../kanadex/labels';
import { AREA_LABEL, areaOf, grammarName, hardest, overview, recordLabel, STAGE_ORDER, topConfusions, type AreaId, type AreaStats } from './stats';

interface Names { totals: Record<AreaId, number | undefined>; name: (area: AreaId, id: string) => string; }

export function StatsPage() {
  const data = useAsync(async (): Promise<Names> => {
    const [kana, words, kanji] = await Promise.all([loadKana(), loadAllWords(), loadAllKanji()]);
    const kanaById = new Map(kana.map((k) => [k.id, k.char]));
    const wordById = new Map(words.words.map((w) => [w.id, w.kanji && !w.usuallyKana ? w.kanji : w.kana]));
    const kanjiById = new Map(kanji.kanji.map((k) => [k.id, k.char]));
    return {
      totals: {
        kana: kana.length, 'word-m': words.words.length, 'word-r': words.words.length,
        'kanji-m': kanji.kanji.length, 'kanji-r': kanji.kanji.length, grammar: undefined,
      },
      name: (area, id) => {
        if (area === 'kana') return kanaById.get(id) ?? id;
        if (area === 'grammar') return grammarName(id);
        const item = splitProgressId(id).itemId;
        return (area.startsWith('word') ? wordById.get(item) : kanjiById.get(item)) ?? item;
      },
    };
  }, []);
  const rows = useLiveQuery(() => db.progress.toArray(), [], [] as Progress[]);
  const records = useLiveQuery(() => db.highscores.toArray(), [], [] as Highscore[]);
  if (data.status === 'loading') return <Loading />;
  if (data.status === 'error') return <ErrorBox error={data.error} />;
  return <Stats names={data.value} rows={rows} records={records} />;
}

const AREA_HREF: Record<AreaId, string> = {
  kana: '#/dex', 'word-m': '#/dex/words', 'word-r': '#/dex/words', 'kanji-m': '#/dex/kanji', 'kanji-r': '#/dex/kanji', grammar: '#/grammar',
};

function Stats({ names, rows, records }: { names: Names; rows: Progress[]; records: Highscore[] }) {
  const now = Date.now();
  const o = useMemo(() => overview(rows, now), [rows]);
  const hard = useMemo(() => hardest(rows, 8), [rows]);
  const pairs = useMemo(() => topConfusions(rows, 8), [rows]);
  const faded = o.areas.filter((a) => a.faded > 0);

  if (o.answers === 0) {
    return <div class="card"><p>Noch keine Antworten gespeichert. Sobald du übst, siehst du hier, was du schon kannst.</p></div>;
  }

  return (
    <div class="stats">
      <div class="card">
        <div class="stat-grid compact st-overview">
          <div class="stat"><strong>{o.answers.toLocaleString('de-DE')}</strong><span>Antworten</span></div>
          <div class="stat"><strong>{percent(o.correct, o.answers)}</strong><span>richtig</span></div>
          <div class="stat"><strong>{o.today}</strong><span>heute geübt</span></div>
          <div class="stat"><strong>{o.week}</strong><span>in 7 Tagen geübt</span></div>
        </div>
        <p class="small muted st-note">Gezählt werden verschiedene Einträge (Zeichen, Wörter, Regeln) – kein Tagesziel, keine Serie.</p>
      </div>

      <h2 class="section-title">Was du kannst</h2>
      <div class="card st-areas">
        {o.areas.map((a) => <AreaRow key={a.id} a={a} total={names.totals[a.id]} />)}
        <ul class="dex-legend st-legend">
          {STAGE_ORDER.map((s) => <li key={s}><span class={`dex-swatch stage-${s}`} aria-hidden="true" />{STAGE_NAMES[s]}</li>)}
        </ul>
      </div>

      {faded.length > 0 && (
        <>
          <h2 class="section-title">Zum Auffrischen</h2>
          <div class="card">
            <p class="small">Länger nicht richtig beantwortet, deshalb eine Stufe gesunken – diese Einträge kommen in den Modi von selbst öfter dran.</p>
            <ul class="plain-list st-faded">
              {faded.map((a) => <li key={a.id}><a href={AREA_HREF[a.id]}>{AREA_LABEL[a.id]}</a> <strong>{a.faded}</strong></li>)}
            </ul>
          </div>
        </>
      )}

      {pairs.length > 0 && (
        <>
          <h2 class="section-title">Häufigste Verwechslungen</h2>
          <div class="card">
            <ul class="plain-list st-list">
              {pairs.map((p) => (
                <li key={`${p.area}|${p.a}|${p.b}`}>
                  <span class="jp st-name" lang="ja">{names.name(p.area, p.a)} ↔ {names.name(p.area, p.b)}</span>
                  <span class="small muted">{AREA_LABEL[p.area]} · {p.count}×</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      {hard.length > 0 && (
        <>
          <h2 class="section-title">Am schwierigsten</h2>
          <div class="card">
            <ul class="plain-list st-list">
              {hard.map((p) => {
                const area = areaOf(p);
                return (
                  <li key={p.itemId}>
                    <span class={`st-name ${area === 'grammar' ? '' : 'jp'}`} lang={area === 'grammar' ? undefined : 'ja'}>{names.name(area, p.itemId)}</span>
                    <span class="small muted">{AREA_LABEL[area]} · Fehlerquote {percent(p.wrong, p.seen)} · {p.seen}×</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}

      {records.length > 0 && (
        <>
          <h2 class="section-title">Rekorde</h2>
          <div class="card">
            <ul class="plain-list st-list">
              {records.slice().sort((a, b) => a.key.localeCompare(b.key)).map((r) => (
                <li key={r.key}>
                  <span class="st-name">{recordLabel(r.key)}</span>
                  <span class="small muted"><strong>{r.score.toLocaleString('de-DE')}</strong> Punkte · {percent(r.correct, r.correct + r.wrong)} richtig · {relativeDay(r.date, now)}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

function AreaRow({ a, total }: { a: AreaStats; total?: number }) {
  return (
    <a class="st-area" href={AREA_HREF[a.id]} data-area={a.id}>
      <div class="st-area-head">
        <strong>{AREA_LABEL[a.id]}</strong>
        <span class="small muted">
          <strong class="st-learned">{a.learned}</strong> gelernt · {a.seen}{total ? ` / ${total.toLocaleString('de-DE')}` : ''} gesehen
          {a.golden > 0 && <> · ★ {a.golden}</>}
        </span>
      </div>
      {a.seen > 0 ? (
        <div class="dex-bar" role="img" aria-label={STAGE_ORDER.map((s) => `${STAGE_NAMES[s]}: ${a.stages[s as 1]}`).join(', ')}>
          {STAGE_ORDER.filter((s) => a.stages[s as 1] > 0).map((s) => <span key={s} class={`dex-bar-seg stage-${s}`} style={{ flexGrow: a.stages[s as 1] }} />)}
        </div>
      ) : <div class="dex-bar"><span class="dex-bar-rest" style={{ flexGrow: 1 }} /></div>}
      {a.answers > 0 && <span class="small muted">{a.answers.toLocaleString('de-DE')} Antworten · {percent(a.correct, a.answers)} richtig</span>}
    </a>
  );
}
