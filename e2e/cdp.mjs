// Minimal Chrome DevTools Protocol client (Node 24 global WebSocket) for headless UI tests.
// Run all suites with `npm run e2e` (needs a build; starts `vite preview` on :4173 if nothing runs there).

/** Chrome/Chromium binary (override with CHROME_PATH). */
export const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
import { writeFileSync } from 'node:fs';

export async function connect(port) {
  let targets;
  for (let i = 0; i < 50; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); break; }
    catch { await sleep(200); }
  }
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
    } else listeners.forEach((l) => l(msg));
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const i = ++id;
      pending.set(i, { resolve, reject });
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const evaluate = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const shot = async (path, full = false) => {
    const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full });
    writeFileSync(path, Buffer.from(r.data, 'base64'));
  };
  const type = async (text) => { for (const ch of text) { await send('Input.insertText', { text: ch }); await sleep(25); } };
  return { send, evaluate, shot, type, on: (l) => listeners.push(l), close: () => ws.close() };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Pretend a Japanese text-to-speech voice exists (headless Chrome has none) so audio buttons
 * show up. Every spoken text is recorded in `window.__spoken`. Call before the first navigation.
 */
export async function fakeJapaneseVoice(c) {
  await c.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      window.__spoken = [];
      const voice = { lang: 'ja-JP', name: 'Test (ja-JP)', voiceURI: 'test-ja', localService: true, default: false };
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
      speechSynthesis.getVoices = () => [voice];
      speechSynthesis.speak = (u) => { if (u.text) window.__spoken.push(u.text); };
      speechSynthesis.cancel = () => {};
    })();`,
  });
}
