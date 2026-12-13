/**
 * patterns/ 폴더의 YAML 셋업 데이터를 디스크에서 읽는다 (Node 전용).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLibrary, SetupEntry } from './entries.js';

export type { SetupEntry } from './entries.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const PATTERNS_DIR = join(ROOT, 'patterns');

export function patternFiles(dir = PATTERNS_DIR): string[] {
  return readdirSync(dir)
    .flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? patternFiles(p) : /\.ya?ml$/.test(n) ? [p] : [];
    })
    .sort();
}

export function loadLibrary(dir = PATTERNS_DIR): SetupEntry[] {
  return buildLibrary(patternFiles(dir).map((file) => ({ file, text: readFileSync(file, 'utf8') })));
}
