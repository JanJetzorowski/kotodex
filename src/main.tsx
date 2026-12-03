import { render } from 'preact';
import { App } from './app';
import { applyTheme, getSetting } from './services/settings';
import './styles.css';

// Ask the browser to keep our IndexedDB data (important on iOS).
navigator.storage?.persist?.().catch(() => undefined);

getSetting('theme').then(applyTheme).catch(() => undefined);

render(<App />, document.getElementById('app')!);
