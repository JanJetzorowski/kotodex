// Settings section: sync iPhone ↔ PC through a secret GitHub gist.
import { useState } from 'preact/hooks';
import { Section, Toggle } from '../components/ui';
import { db } from '../db';
import { useLiveQuery } from '../lib/useLiveQuery';
import { setValue } from '../services/settings';
import { disconnectSync, SYNC_KEYS, syncNow, type SyncStatus } from '../services/sync';
import { mergeMessage } from './mergeMessage';

const TOKEN_URL = 'https://github.com/settings/tokens/new?scopes=gist&description=kotodex';

interface SyncState { token: string; auto: boolean; last: SyncStatus | null; gistId: string | null; }

export function SyncSection() {
  const state = useLiveQuery<SyncState>(async () => {
    const rows = await db.settings.bulkGet([SYNC_KEYS.token, SYNC_KEYS.auto, SYNC_KEYS.last, SYNC_KEYS.gistId]);
    return {
      token: (rows[0]?.value as string | undefined) ?? '',
      auto: (rows[1]?.value as boolean | undefined) ?? false,
      last: (rows[2]?.value as SyncStatus | undefined) ?? null,
      gistId: (rows[3]?.value as string | undefined) ?? null,
    };
  }, [], { token: '', auto: false, last: null, gistId: null });
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function run() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await syncNow();
      setMsg({ ok: true, text: r.created ? 'Gist angelegt und Lernstand hochgeladen. Jetzt auf dem anderen Gerät denselben Token eintragen.' : r.summary ? mergeMessage(r.summary) : 'Abgeglichen.' });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
      await setValue(SYNC_KEYS.last, { at: Date.now(), ok: false, message: (e as Error).message } satisfies SyncStatus);
    } finally {
      setBusy(false);
    }
  }

  async function connect() {
    const token = input.trim();
    if (!token) return;
    await setValue(SYNC_KEYS.token, token);
    setInput('');
    await run();
  }

  return (
    <Section title="Abgleich iPhone ↔ PC">
      {!state.token ? (
        <>
          <p class="small">Dein Lernstand kann automatisch über ein <strong>geheimes GitHub-Gist</strong> zwischen deinen Geräten wandern. Einmalig pro Gerät:</p>
          <ol class="plain-list numbered small">
            <li><a href={TOKEN_URL} target="_blank" rel="noopener noreferrer">Neuen GitHub-Token anlegen ↗</a> (klassischer Token, nur das Häkchen <strong>„gist“</strong>, Ablaufdatum nach Wunsch).</li>
            <li>Token kopieren und hier einfügen – auf dem iPhone und auf dem PC denselben oder je einen eigenen.</li>
          </ol>
          <div class="sync-row">
            <input class="sync-input" type="password" autoComplete="off" spellcheck={false} placeholder="ghp_…" value={input} onInput={(e) => setInput(e.currentTarget.value)} aria-label="GitHub-Token" />
            <button class="btn btn-primary" onClick={connect} disabled={!input.trim() || busy}>Verbinden</button>
          </div>
        </>
      ) : (
        <>
          <p class="small">
            Verbunden{state.gistId ? ' (Gist angelegt)' : ''}.{' '}
            {state.last && (state.last.ok
              ? <>Letzter Abgleich: {new Date(state.last.at).toLocaleString('de-DE')}.</>
              : <span class="text-bad">Letzter Versuch fehlgeschlagen: {state.last.message}</span>)}
          </p>
          <div class="btn-row">
            <button class="btn btn-primary" onClick={run} disabled={busy}>{busy ? 'Gleiche ab …' : 'Jetzt abgleichen'}</button>
            <button class="btn" onClick={() => { void disconnectSync(); setMsg(null); }} disabled={busy}>Trennen</button>
          </div>
          <Toggle
            label="Automatisch abgleichen"
            hint="Beim Öffnen der App und beim Zurückkehren zu ihr (höchstens alle 5 Minuten)"
            checked={state.auto}
            onChange={(v) => setValue(SYNC_KEYS.auto, v)}
          />
        </>
      )}
      {msg && <p class={`small ${msg.ok ? 'text-good' : 'text-bad'}`} role="status">{msg.text}</p>}
      <p class="small muted">
        Abgeglichen wird wie beim Backup-Import „Zusammenführen“ (neuerer Stand gewinnt). Das Gist ist geheim, aber wer seinen Link kennt,
        kann es lesen: Es enthält Lernstand, Rekorde und Eselsbrücken – nie den Token. „Trennen“ löscht nur den Token auf diesem Gerät.
      </p>
    </Section>
  );
}
