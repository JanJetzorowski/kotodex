import { useEffect, useRef, useState } from 'preact/hooks';
import { Section, Segmented, Toggle } from '../components/ui';
import { db } from '../db';
import { useLiveQuery } from '../lib/useLiveQuery';
import { exportBackup, mergeBackup, parseBackup, restoreBackup, type BackupFile, type MergeSummary } from '../services/backup';
import { applyTheme, getSetting, setSetting, useSettings, type Theme } from '../services/settings';

type Msg = { kind: 'ok' | 'error'; text: string } | null;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function mergeMessage({ progress: p, highscores: h, settings: st }: MergeSummary): string {
  const taken = p.added + p.updated;
  const parts = [
    taken
      ? `${plural(taken, 'Eintrag', 'Einträge')} aus der Sicherung übernommen (${p.added} neu, ${p.updated} aktueller)`
      : 'Keine neueren Einträge in der Sicherung',
    `${plural(p.unchanged, 'Eintrag war', 'Einträge waren')} hier schon aktuell`,
  ];
  const records = h.added + h.improved;
  if (records) parts.push(`${plural(records, 'Rekord', 'Rekorde')} übernommen`);
  if (st.updated) parts.push(`${plural(st.updated, 'Eselsbrücke/Liste', 'Eselsbrücken/Listen')} aktualisiert`);
  return `Zusammengeführt: ${parts.join(', ')}.`;
}

export function SettingsPage() {
  const settings = useSettings();
  const counts = useLiveQuery(
    async () => ({ progress: await db.progress.count(), highscores: await db.highscores.count() }),
    [], { progress: 0, highscores: 0 },
  );
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [pending, setPending] = useState<BackupFile | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null));
  }, []);

  async function onExport() {
    setMsg(null);
    try {
      const r = await exportBackup();
      if (r !== 'cancelled') setMsg({ kind: 'ok', text: 'Backup erstellt.' });
    } catch (e) {
      setMsg({ kind: 'error', text: `Export fehlgeschlagen: ${(e as Error).message}` });
    }
  }

  async function onFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setMsg(null);
    try {
      setPending(parseBackup(await file.text()));
    } catch (err) {
      setMsg({ kind: 'error', text: (err as Error).message });
    }
  }

  async function confirmImport(how: 'merge' | 'replace') {
    if (!pending) return;
    try {
      if (how === 'merge') {
        const summary = await mergeBackup(pending);
        setMsg({ kind: 'ok', text: mergeMessage(summary) });
      } else {
        await restoreBackup(pending);
        setMsg({ kind: 'ok', text: `Wiederhergestellt: ${plural(pending.progress.length, 'Eintrag', 'Einträge')}, ${plural(pending.highscores.length, 'Rekord', 'Rekorde')}.` });
      }
      applyTheme(await getSetting('theme')); // mirror to localStorage for the first paint
    } catch (err) {
      setMsg({ kind: 'error', text: `Import fehlgeschlagen: ${(err as Error).message}` });
    }
    setPending(null);
  }

  return (
    <>
      <Section title="Spiel">
        <Toggle label="Sounds" hint="Kurze Töne bei richtig, falsch und Combos" checked={settings.sound} onChange={(v) => setSetting('sound', v)} />
      </Section>

      <Section title="Darstellung">
        <Segmented<Theme>
          options={[{ value: 'system', label: 'System' }, { value: 'dark', label: 'Dunkel' }, { value: 'light', label: 'Hell' }]}
          value={settings.theme}
          onChange={(v) => setSetting('theme', v)}
        />
        <Toggle
          label="Englisch zusätzlich zeigen"
          hint="Kleine englische Zeile unter deutschen Bedeutungen im Quiz – gut zum Abgleichen der Übersetzungen"
          checked={settings.showEnglish}
          onChange={(v) => setSetting('showEnglish', v)}
        />
      </Section>

      <Section title="Daten & Backup">
        <p class="small">
          Dein Fortschritt liegt nur auf diesem Gerät: <strong>{plural(counts.progress, 'Eintrag', 'Einträge')}</strong>,{' '}
          <strong>{plural(counts.highscores, 'Rekord', 'Rekorde')}</strong>.
        </p>
        <p class="small muted">
          iPhone und PC abgleichen: auf einem Gerät exportieren, auf dem anderen importieren und „Zusammenführen“ wählen.
        </p>
        <p class="small muted">
          Dauerhafter Speicher:{' '}
          {persisted === null ? 'unbekannt' : persisted ? '✓ vom Browser zugesichert' : 'nicht zugesichert – auf dem iPhone die App über „Zum Home-Bildschirm“ installieren und regelmäßig ein Backup machen.'}
        </p>
        <div class="btn-row">
          <button class="btn btn-primary" onClick={onExport}>Backup exportieren</button>
          <button class="btn" onClick={() => fileRef.current?.click()}>Backup importieren</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onFile} />
        </div>
        {pending && (
          <div class="confirm-box">
            <p class="small">
              Sicherung vom <strong>{new Date(pending.exportedAt).toLocaleString('de-DE')}</strong> mit {plural(pending.progress.length, 'Eintrag', 'Einträgen')}{' '}
              und {plural(pending.highscores.length, 'Rekord', 'Rekorden')}.
            </p>
            <ul class="plain-list small">
              <li><strong>Zusammenführen:</strong> Pro Zeichen, Wort und Kanji gilt der zuletzt geübte Stand, bei Rekorden der höhere. Einstellungen dieses Geräts bleiben; bei Eselsbrücken gilt die neuere Fassung.</li>
              <li><strong>Ersetzen:</strong> Alle aktuellen Daten auf diesem Gerät werden durch die Sicherung überschrieben.</li>
            </ul>
            <div class="btn-row">
              <button class="btn btn-primary" onClick={() => confirmImport('merge')}>Zusammenführen</button>
              <button class="btn btn-danger" onClick={() => confirmImport('replace')}>Ersetzen</button>
              <button class="btn" onClick={() => setPending(null)}>Abbrechen</button>
            </div>
          </div>
        )}
        {msg && <p class={`small ${msg.kind === 'error' ? 'text-bad' : 'text-good'}`} role="status">{msg.text}</p>}
      </Section>

      <p class="muted small center pad-top">kotodex v{__APP_VERSION__}</p>
    </>
  );
}
