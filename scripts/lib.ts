// Shared helpers for the data pipeline scripts.
import { existsSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gunzipSync } from 'node:zlib';

export const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
export const RAW = join(ROOT, 'data-raw');
export const OUT = join(ROOT, 'public', 'data');
export const JMDICT_REPO = 'scriptin/jmdict-simplified';
const UA = { 'User-Agent': 'kotodex-data-pipeline' };

export const refresh = process.argv.includes('--refresh');

export async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url, { headers: { ...UA, Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json() as Promise<T>;
}

/** Downloads once into data-raw/ (re-download with --refresh). Raw files are only ever parsed as data. */
export async function download(url: string, dest: string): Promise<void> {
  if (existsSync(dest) && !refresh) {
    console.log(`  cached   ${relative(ROOT, dest)}`);
    return;
  }
  const r = await fetch(url, { headers: UA, redirect: 'follow' });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  writeFileSync(dest, buf);
  console.log(`  download ${relative(ROOT, dest)} (${(buf.length / 1e6).toFixed(1)} MB)`);
}

/** Minimal tar reader: returns the first regular file whose name ends with `suffix`. */
export function untarFirst(tgz: Buffer, suffix: string): Buffer {
  const tar = gunzipSync(tgz);
  for (let off = 0; off + 512 <= tar.length;) {
    const header = tar.subarray(off, off + 512);
    if (header.every((b) => b === 0)) break;
    const name = header.subarray(0, 100).toString('utf8').replace(/\0.*$/s, '');
    const size = parseInt(header.subarray(124, 136).toString('ascii').replace(/\0.*$/s, '').trim() || '0', 8);
    const type = String.fromCharCode(header[156] || 48);
    const start = off + 512;
    if ((type === '0' || type === '\0') && name.endsWith(suffix)) return tar.subarray(start, start + size);
    off = start + Math.ceil(size / 512) * 512;
  }
  throw new Error(`no *${suffix} in archive`);
}

export interface Release { tag_name: string; assets: { name: string; browser_download_url: string }[]; }

/** Latest jmdict-simplified release and a finder for its assets by prefix (e.g. "jmdict-eng", "kanjidic2-en"). */
export async function jmdictRelease(): Promise<{ release: Release; asset: (prefix: string) => Release['assets'][number] }> {
  const release = await getJson<Release>(`https://api.github.com/repos/${JMDICT_REPO}/releases/latest`);
  const asset = (prefix: string) => {
    const a = release.assets.find((x) => new RegExp(`^${prefix}-\\d[^/]*\\.json\\.tgz$`).test(x.name));
    if (!a) throw new Error(`no ${prefix} asset in ${release.tag_name}`);
    return a;
  };
  return { release, asset };
}

/** bzip2 → plain bytes (Tatoeba exports). */
export async function bunzip2(buf: Buffer): Promise<Buffer> {
  const { default: Bunzip } = await import('seek-bzip');
  return Bunzip.decode(buf);
}

/** Minimal tar reader for an already decompressed archive: first regular file whose name ends with `suffix`. */
export function untarPlainFirst(tar: Buffer, suffix: string): Buffer {
  for (let off = 0; off + 512 <= tar.length;) {
    const header = tar.subarray(off, off + 512);
    if (header.every((b) => b === 0)) break;
    const name = header.subarray(0, 100).toString('utf8').replace(/\0.*$/s, '');
    const size = parseInt(header.subarray(124, 136).toString('ascii').replace(/\0.*$/s, '').trim() || '0', 8);
    const type = String.fromCharCode(header[156] || 48);
    const start = off + 512;
    if ((type === '0' || type === '\0') && name.endsWith(suffix)) return tar.subarray(start, start + size);
    off = start + Math.ceil(size / 512) * 512;
  }
  throw new Error(`no *${suffix} in archive`);
}
