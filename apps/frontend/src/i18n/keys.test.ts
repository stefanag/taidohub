import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

import { ERROR_CODE_LIST } from '@repo/contracts/errors';
import { describe, expect, it } from 'vitest';

import en from './locales/en.json';
import fi from './locales/fi.json';
import sv from './locales/sv.json';

/**
 * Guards CLAUDE.md Hard Rule 8: every key the code asks for exists in all
 * three locale files, and the files hold the same keys. A key missing from a
 * locale makes i18next fall back to `defaultValue` or English, so Swedish and
 * Finnish users see English without anyone noticing.
 *
 * Only literal keys (`t('a.b')`) can be checked; keys built at run time
 * (`` t(`status.${x}`) ``) are not.
 */
// Vitest runs in jsdom, where import.meta.url is not a file URL; the test file's directory is.
const SRC = resolve(__dirname, '..');
const LOCALES = { en, sv, fi } as Record<string, Record<string, unknown>>;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory())
      return /^(test|__tests__|__mocks__)$/.test(name) ? [] : sourceFiles(path);
    return /\.tsx?$/.test(name) &&
      !/\.(test|spec|stories)\.tsx?$|\.d\.ts$|routeTree\.gen\.ts$/.test(name)
      ? [path]
      : [];
  });
}

function flatKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([key, value]) =>
    value && typeof value === 'object'
      ? flatKeys(value as Record<string, unknown>, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );
}

const KEY_CALL = /\bt\(\s*(['"])([A-Za-z0-9_.-]+)\1/g;

function usedKeys(): Map<string, string[]> {
  const used = new Map<string, string[]>();
  for (const file of sourceFiles(SRC)) {
    for (const match of readFileSync(file, 'utf8').matchAll(KEY_CALL)) {
      const key = match[2]!;
      used.set(key, [...(used.get(key) ?? []), relative(SRC, file)]);
    }
  }
  return used;
}

describe('translation keys', () => {
  const keys = Object.fromEntries(
    Object.entries(LOCALES).map(([locale, messages]) => [locale, new Set(flatKeys(messages))]),
  );
  const exists = (locale: string, key: string): boolean =>
    keys[locale]!.has(key) || keys[locale]!.has(`${key}_one`) || keys[locale]!.has(`${key}_other`);

  it('every key used in the code exists in en, sv and fi', () => {
    const missing = [...usedKeys()]
      .flatMap(([key, files]) =>
        Object.keys(LOCALES)
          .filter((locale) => !exists(locale, key))
          .map((locale) => `${locale}: ${key} (${files[0]})`),
      )
      .sort();
    expect(missing).toEqual([]);
  });

  it('the three locale files hold the same keys', () => {
    const all = new Set(Object.values(keys).flatMap((set) => [...set]));
    const gaps = [...all]
      .flatMap((key) =>
        Object.keys(LOCALES)
          .filter((l) => !keys[l]!.has(key))
          .map((l) => `${l}: ${key}`),
      )
      .sort();
    expect(gaps).toEqual([]);
  });

  it('every API error code has a text (errors.api.<CODE>)', () => {
    // The error helper (shared/api/errorMessage.ts) builds these keys at run time.
    const missing = ERROR_CODE_LIST.filter((code) => !exists('en', `errors.api.${code}`));
    expect(missing).toEqual([]);
  });
});
