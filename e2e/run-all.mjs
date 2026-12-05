// Runs all headless browser suites against `vite preview` (iPhone viewport 390×844).
//   npm run build && npm run e2e
// Screenshots land in e2e/shots/ (not committed). Chrome path: CHROME_PATH env.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const E2E = join(ROOT, 'e2e');
const SHOTS = join(E2E, 'shots');
const DATA = join(ROOT, 'public', 'data');
const KANA = join(DATA, 'kana.json');
const BASE_URL = 'http://localhost:4173/';
const tmp = (n) => join(tmpdir(), `kotodex-e2e-${n}`);
const only = process.argv.slice(2);

const suites = [
  ['speed', ['speed.mjs', SHOTS, KANA, tmp('speed'), 'dark'], 'speed'],
  ['backup', ['backup.mjs', tmp('speed'), join(SHOTS, 'backup.json'), join(SHOTS, 'backup-confirm.png')], null], // reuses the speed profile
  ['retype', ['retype.mjs', SHOTS, KANA, tmp('retype')], 'retype'],
  ['endless', ['endless.mjs', SHOTS, KANA, tmp('endless'), 'dark'], 'endless'],
  ['weak', ['weak.mjs', SHOTS, KANA, tmp('weak'), 'dark'], 'weak'],
  ['words', ['words.mjs', SHOTS, KANA, tmp('words'), 'dark'], 'words'],
  ['dex', ['dex.mjs', SHOTS, tmp('dex'), 'light'], 'dex'],
  ['dict', ['dict.mjs', SHOTS, tmp('dict'), 'dark'], 'dict'],
  ['vocab', ['vocab.mjs', SHOTS, DATA, tmp('vocab'), 'dark'], 'vocab'],
  ['kanji', ['kanji.mjs', SHOTS, tmp('kanji'), 'dark'], 'kanji'],
  ['cards', ['cards.mjs', SHOTS, tmp('cards'), 'dark'], 'cards'],
  ['overview', ['overview.mjs', SHOTS, tmp('overview'), 'dark'], 'overview'],
  ['grammar', ['grammar.mjs', SHOTS, DATA, tmp('grammar'), 'dark'], 'grammar'],
  ['sync', ['sync.mjs', SHOTS, tmp('sync'), 'dark'], 'sync'],
];

async function reachable() {
  try { return (await fetch(BASE_URL)).ok; } catch { return false; }
}

async function main() {
  mkdirSync(SHOTS, { recursive: true });
  let server = null;
  if (!(await reachable())) {
    console.log('starting vite preview …');
    server = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], { cwd: ROOT, shell: true, stdio: 'ignore' });
    for (let i = 0; i < 60 && !(await reachable()); i++) await new Promise((r) => setTimeout(r, 500));
    if (!(await reachable())) throw new Error('preview server did not start – run "npm run build" first');
  }
  const results = [];
  for (const [name, args, profile] of suites) {
    if (only.length && !only.includes(name)) continue;
    if (profile) rmSync(tmp(profile), { recursive: true, force: true });
    const t0 = Date.now();
    const r = spawnSync('node', args, { cwd: E2E, encoding: 'utf8', timeout: 600_000 });
    const out = (r.stdout ?? '') + (r.stderr ?? '');
    const failed = out.split('\n').filter((l) => l.startsWith('✗ ') || l.startsWith('PROBLEMS') || l.startsWith('SCRIPT') || l.includes('EXC '));
    const ok = r.status === 0 && failed.length === 0 && /all good|no console errors|no exceptions/.test(out);
    results.push({ name, ok, secs: Math.round((Date.now() - t0) / 1000) });
    console.log(`${ok ? '✓' : '✗'} ${name.padEnd(8)} ${Math.round((Date.now() - t0) / 1000)}s${ok ? '' : '\n' + out}`);
  }
  if (server) {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F']);
    else server.kill();
  }
  const bad = results.filter((r) => !r.ok);
  console.log(bad.length ? `\n${bad.length} suite(s) failed: ${bad.map((r) => r.name).join(', ')}` : `\nall ${results.length} suites passed`);
  process.exit(bad.length ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
