import { navigate } from '../lib/router';
import { PageHeader, Segmented } from '../components/ui';
import { InfoPage } from './InfoPage';
import { SettingsPage } from './SettingsPage';

export function MoreTab({ route }: { route: string }) {
  const sub = route === '/more/info' ? 'info' : 'settings';
  return (
    <>
      <PageHeader title="Mehr" />
      <Segmented
        options={[{ value: 'settings', label: 'Einstellungen' }, { value: 'info', label: 'Info & Lizenzen' }]}
        value={sub}
        onChange={(v) => navigate(v === 'info' ? '/more/info' : '/more')}
      />
      {sub === 'info' ? <InfoPage /> : <SettingsPage />}
    </>
  );
}
