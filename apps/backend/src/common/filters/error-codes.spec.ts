import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

import { ERROR_CODE_LIST } from '@repo/contracts/errors';
import { describe, expect, it } from 'vitest';

/**
 * Every error code the backend sends must be listed in `ErrorCodes`
 * (`@repo/contracts/errors`). The web app translates errors by code, and its
 * own test checks that each listed code has a translation, so an unlisted
 * code would reach users as an untranslated generic error.
 *
 * Finds codes written as `code: 'X'`, `ErrorCodes.X`, and the first string
 * argument of the small `conflict('X', …)` / `rpcError(403, 'X', …)` helpers.
 */
const SRC = resolve(__dirname, '../..');

const PATTERNS = [
  /\bcode:\s*'([A-Z][A-Z_]+)'/g,
  /\bErrorCodes\.([A-Z][A-Z_]+)/g,
  /\b(?:conflict|rpcError)\(\s*(?:\d+,\s*)?'([A-Z][A-Z_]+)'/g,
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return name.endsWith('.ts') && !name.endsWith('.spec.ts') ? [path] : [];
  });
}

describe('error codes', () => {
  it('every code the backend sends is listed in ErrorCodes', () => {
    const listed = new Set<string>(ERROR_CODE_LIST);
    const unlisted: string[] = [];
    for (const file of sourceFiles(SRC)) {
      const text = readFileSync(file, 'utf8');
      for (const pattern of PATTERNS) {
        for (const match of text.matchAll(pattern)) {
          const code = match[1]!;
          if (!listed.has(code)) unlisted.push(`${code} (${relative(SRC, file)})`);
        }
      }
    }
    expect([...new Set(unlisted)].sort()).toEqual([]);
  });
});
