import { describe, expect, it } from 'vitest';
import type { BackupFile, MergeSummary } from './backup';
import { SYNC_FILE, SYNC_KEYS, syncNow, type SyncDeps } from './sync';

const backup = (n: number): BackupFile => ({ app: 'kotodex', version: 1, exportedAt: '', progress: [], highscores: [], settings: [{ key: 'n', value: n }] });
const summary: MergeSummary = { progress: { added: 1, updated: 0, unchanged: 0 }, highscores: { added: 0, improved: 0 }, settings: { added: 0 } };

/** In-memory device + fake GitHub API holding one account's gists. */
function setup(gists: Record<string, string>, token = 'tok') {
  const store = new Map<string, unknown>([[SYNC_KEYS.token, token]]);
  const merged: BackupFile[] = [];
  const calls: string[] = [];
  const deps: SyncDeps = {
    get: async (k, fb) => (store.has(k) ? store.get(k) : fb) as never,
    set: async (k, v) => { store.set(k, v); },
    backup: async () => backup(42),
    merge: async (b) => { merged.push(b); return summary; },
  };
  const f = (async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    calls.push(`${method} ${url.replace('https://api.github.com', '')}`);
    if ((init?.headers as Record<string, string>)?.Authorization !== 'Bearer tok') return new Response('', { status: 401 });
    const path = url.replace('https://api.github.com', '');
    if (path.startsWith('/gists?')) return Response.json(Object.entries(gists).map(([id]) => ({ id, files: { [SYNC_FILE]: {} } })));
    if (path === '/gists' && method === 'POST') { gists.g1 = JSON.parse(init!.body as string).files[SYNC_FILE].content; return Response.json({ id: 'g1', files: {} }); }
    const id = path.split('/')[2];
    if (method === 'PATCH') { gists[id] = JSON.parse(init!.body as string).files[SYNC_FILE].content; return Response.json({ id, files: {} }); }
    return gists[id] ? Response.json({ id, files: { [SYNC_FILE]: { content: gists[id] } } }) : new Response('', { status: 404 });
  }) as typeof fetch;
  return { store, merged, calls, deps, f, gists };
}

describe('syncNow', () => {
  it('first device: creates the secret gist with the local data', async () => {
    const t = setup({});
    const r = await syncNow(t.f, t.deps);
    expect(r.created).toBe(true);
    expect(t.store.get(SYNC_KEYS.gistId)).toBe('g1');
    expect(JSON.parse(t.gists.g1).settings).toEqual([{ key: 'n', value: 42 }]);
    expect(t.calls.some((c) => c.startsWith('POST /gists'))).toBe(true);
  });
  it('second device: finds the gist, merges it, then pushes the combined data', async () => {
    const t = setup({ abc: JSON.stringify(backup(7)) });
    const r = await syncNow(t.f, t.deps);
    expect(r.created).toBe(false);
    expect(r.summary).toEqual(summary);
    expect(t.merged[0].settings).toEqual([{ key: 'n', value: 7 }]);
    expect(t.store.get(SYNC_KEYS.gistId)).toBe('abc');
    expect(t.calls.at(-1)).toBe('PATCH /gists/abc');
  });
  it('clear German errors (wrong token, no token)', async () => {
    const t = setup({}, 'wrong');
    await expect(syncNow(t.f, t.deps)).rejects.toThrow('Token ab');
    const u = setup({}, '');
    await expect(syncNow(u.f, u.deps)).rejects.toThrow('Noch kein Token');
  });
});
