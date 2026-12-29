import {readdirSync, readFileSync} from 'node:fs';
import {relative, resolve} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {
  clearDateTimeFormatCache,
  formatFilenameTimestamp,
  formatSystemDate,
  formatSystemDateAndTime,
  formatSystemDateTime,
  formatSystemDateTimestamp,
  formatSystemTime,
  formatSystemTimeTimestamp,
  formatSystemTimestamp,
  getActiveTimeFormat,
  getSystemDateTimeFormat,
  getSystemHourCycle,
  getSystemLocale,
  getSystemTimeFormat,
  normalizeTimeFormat,
  setActiveTimeFormat,
  toDate
} from '@helpers/date/systemDateTime';
import {getFullDate} from '@helpers/date/getFullDate';
import getTimeFormat from '@helpers/getTimeFormat';
import {formatTimePreview, GENERAL_TIME_FORMATS} from '@components/vueTabs/generalSettingsModel';
import {registerPlatformAdapter, resetPlatformAdapter} from '@/ugram/platform';
import I18n from '@lib/langPack';

const ROOT_DIR = resolve('.');
const SRC_DIR = resolve(ROOT_DIR, 'src');
const SKIP_DIRS = new Set(['vendor', 'tests', 'scripts', 'proto', 'mock']);

function walkSourceFiles(dir, out = []) {
  for(const entry of readdirSync(dir, {withFileTypes: true})) {
    if(entry.isDirectory()) {
      if(SKIP_DIRS.has(entry.name)) continue;
      walkSourceFiles(resolve(dir, entry.name), out);
    } else if(/\.(?:js|mjs|ts|tsx|vue)$/.test(entry.name) && !/\.test\./.test(entry.name)) {
      out.push(resolve(dir, entry.name));
    }
  }
  return out;
}

describe('systemDateTime', () => {
  afterEach(() => {
    resetPlatformAdapter();
    setActiveTimeFormat('system');
    clearDateTimeFormatCache();
  });

  it('honors platform-specific OS locale and hourCycle overrides from the platform adapter', () => {
    const sample = new Date(2026, 11, 29, 20, 8, 5);
    registerPlatformAdapter({
      id: 'electron',
      os: 'linux',
      isNative: true,
      isDesktop: true,
      locale: {
        getSystemFormatting: () => ({locale: 'en-US', hourCycle: 'h23', platform: 'linux', source: 'gnome'})
      }
    });
    expect(getSystemLocale()).toBe('en-US');
    expect(getSystemHourCycle()).toBe('h23');
    expect(formatSystemTime(sample)).toBe('20:08');

    registerPlatformAdapter({
      id: 'electron',
      os: 'linux',
      isNative: true,
      isDesktop: true,
      locale: {
        getSystemFormatting: () => ({locale: 'pt-BR', hourCycle: 'h23', platform: 'linux', source: 'kde:LANG'})
      }
    });
    clearDateTimeFormatCache();
    expect(getSystemLocale()).toBe('pt-BR');
    expect(formatSystemDate(sample)).toBe('29/12/2026');
    expect(formatSystemTime(sample)).toBe('20:08');
  });

  it('normalizes timeFormat variants cleanly', () => {
    expect(normalizeTimeFormat('system')).toBe('system');
    expect(normalizeTimeFormat('')).toBe('system');
    expect(normalizeTimeFormat(undefined)).toBe('system');
    expect(normalizeTimeFormat(null)).toBe('system');
    expect(normalizeTimeFormat('12h')).toBe('h12');
    expect(normalizeTimeFormat('h12')).toBe('h12');
    expect(normalizeTimeFormat('h11')).toBe('h12');
    expect(normalizeTimeFormat('24h')).toBe('h23');
    expect(normalizeTimeFormat('h23')).toBe('h23');
    expect(normalizeTimeFormat('h24')).toBe('h23');
    expect(normalizeTimeFormat('unknown')).toBe('system');
  });

  it('resolves system locale and hour cycle via Intl without DOM hacks', () => {
    expect(typeof getSystemLocale() === 'string' || getSystemLocale() === undefined).toBe(true);
    expect(getSystemHourCycle('pt-BR')).toBe('h23');
    expect(getSystemHourCycle('en-US')).toBe('h12');
    expect(getSystemTimeFormat('pt-BR')).toBe('h23');
    expect(getSystemTimeFormat('en-US')).toBe('h12');
    expect(getTimeFormat('pt-BR')).toBe('h23');
    expect(getTimeFormat('en-US')).toBe('h12');
  });

  it('formats pt-BR 24-hour time as 20:08 without AM/PM and respects explicit overrides', () => {
    const sample = new Date(2026, 11, 29, 20, 8, 5);

    expect(formatSystemTime(sample, {locale: 'pt-BR', timeFormat: 'system'})).toBe('20:08');
    expect(formatSystemTime(sample, {locale: 'pt-BR', timeFormat: 'h23'})).toBe('20:08');
    expect(formatSystemTime(sample, {locale: 'pt-BR', timeFormat: '24h'})).toBe('20:08');
    expect(formatSystemTime(sample, {locale: 'pt-BR', timeFormat: 'h24'})).toBe('20:08');
    expect(formatSystemTime(sample, {locale: 'pt-BR', timeFormat: 'system', withSeconds: true})).toBe('20:08:05');

    const pt12 = formatSystemTime(sample, {locale: 'pt-BR', timeFormat: 'h12'});
    expect(pt12).toMatch(/08:08/);
    expect(pt12).toMatch(/PM/i);

    const pt12Alias = formatSystemTime(sample, {locale: 'pt-BR', timeFormat: '12h'});
    expect(pt12Alias).toMatch(/08:08/);
    expect(pt12Alias).toMatch(/PM/i);

    expect(formatSystemTime(sample, {locale: 'en-US', timeFormat: 'h23'})).toBe('20:08');
    expect(formatSystemTime(sample, {locale: 'en-US', timeFormat: 'system'})).toMatch(/08:08\s*PM/i);
  });

  it('formats dates, combined date+time, unix timestamps, and invalid values safely', () => {
    const sample = new Date(2026, 11, 29, 20, 8, 5);
    const unixSec = Math.floor(sample.getTime() / 1000);

    expect(formatSystemDate(sample, {}, {locale: 'pt-BR'})).toBe('29/12/2026');
    expect(formatSystemDate(sample, {day: 'numeric', month: 'short'}, {locale: 'pt-BR'})).toMatch(/29/);
    expect(formatSystemDate(
      new Date(Date.UTC(1992, 3, 14)),
      {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'},
      {locale: 'en-US'}
    )).toBe('April 14, 1992');

    const combinedPt = formatSystemDateAndTime(sample, {locale: 'pt-BR', timeFormat: 'system'});
    expect(combinedPt).toContain('20:08');
    expect(combinedPt).not.toMatch(/AM|PM/i);

    const combinedPtSec = formatSystemDateAndTime(sample, {
      locale: 'pt-BR',
      timeFormat: 'system',
      withSeconds: true
    });
    expect(combinedPtSec).toContain('20:08:05');
    expect(combinedPtSec).not.toMatch(/AM|PM/i);

    const combinedPt12 = formatSystemDateAndTime(sample, {locale: 'pt-BR', timeFormat: 'h12'});
    expect(combinedPt12).toMatch(/08:08/);
    expect(combinedPt12).toMatch(/PM/i);

    expect(formatSystemTimestamp(unixSec, {locale: 'pt-BR', timeFormat: 'system'})).toContain('20:08');
    expect(formatSystemDateTimestamp(unixSec, {}, {locale: 'pt-BR'})).toBe('29/12/2026');
    expect(formatSystemTimeTimestamp(unixSec, {locale: 'pt-BR', timeFormat: 'system'})).toBe('20:08');

    expect(toDate(null)).toBeNull();
    expect(toDate(undefined)).toBeNull();
    expect(toDate(Number.NaN)).toBeNull();
    expect(toDate(new Date('invalid'))).toBeNull();
    expect(formatSystemDateTime(null, {hour: '2-digit', minute: '2-digit'})).toBe('');
    expect(formatSystemTimestamp(undefined)).toBe('');
  });

  it('caches formatters and invalidates cache when active timeFormat changes', () => {
    const f1 = getSystemDateTimeFormat({hour: '2-digit', minute: '2-digit'}, {locale: 'pt-BR'});
    const f2 = getSystemDateTimeFormat({hour: '2-digit', minute: '2-digit'}, {locale: 'pt-BR'});
    expect(f1).toBe(f2);
    expect(getActiveTimeFormat()).toBe('system');

    setActiveTimeFormat('h12');
    expect(getActiveTimeFormat()).toBe('h12');
    const f3 = getSystemDateTimeFormat({hour: '2-digit', minute: '2-digit'}, {locale: 'pt-BR'});
    expect(f3).not.toBe(f1);
    expect(f3.format(new Date(2026, 11, 29, 20, 8))).toMatch(/08:08.*PM/i);

    // Explicit hour12 option is respected even when activeTimeFormat is h12
    const explicit24 = getSystemDateTimeFormat(
      {hour: '2-digit', minute: '2-digit', hour12: false},
      {locale: 'en-US'}
    );
    expect(explicit24.format(new Date(2026, 11, 29, 20, 8))).toBe('20:08');
  });

  it('formats deterministic filesystem-safe filename timestamps', () => {
    const sample = new Date(2026, 11, 29, 20, 8, 5);
    expect(formatFilenameTimestamp(sample)).toBe('2026-12-29_20-08-05');
    expect(formatFilenameTimestamp(null)).toBe('');
  });

  it('formats getFullDate using systemDateTime and honors noTime/noSeconds/monthAsNumber', () => {
    const sample = new Date(2026, 11, 29, 20, 8, 5);

    const fullPt = getFullDate(sample, {locale: 'pt-BR', timeFormat: 'system'});
    expect(fullPt).toContain('20:08:05');
    expect(fullPt).not.toMatch(/AM|PM/i);

    const shortNoSec = getFullDate(sample, {
      monthAsNumber: true,
      noSeconds: true,
      locale: 'pt-BR',
      timeFormat: 'system'
    });
    expect(shortNoSec).toContain('29/12/2026');
    expect(shortNoSec).toContain('20:08');
    expect(shortNoSec).not.toContain('20:08:05');

    const dateOnly = getFullDate(sample, {
      noTime: true,
      monthAsNumber: true,
      locale: 'pt-BR'
    });
    expect(dateOnly).toBe('29/12/2026');
  });

  it('offers system time format first in GENERAL_TIME_FORMATS and formats previews via systemDateTime', () => {
    expect(GENERAL_TIME_FORMATS[0]).toEqual({
      value: 'system',
      langKey: 'General.TimeFormat.System',
      testId: 'general-time-system'
    });

    const sample = new Date(2026, 11, 29, 20, 8, 5);
    expect(formatTimePreview(sample, 'system', 'pt-BR')).toBe('20:08');
    expect(formatTimePreview(sample, 'h23', 'en-US')).toBe('20:08');
    expect(formatTimePreview(sample, 'h12', 'en-US')).toMatch(/08:08\s*PM/i);
  });

  it('routes I18n time format state and IntlDateElement updates through systemDateTime', () => {
    I18n.setTimeFormat('h23', false);
    expect(I18n.getTimeFormat()).toBe('h23');

    const date = new Date(2026, 11, 29, 20, 8, 0);
    const intlEl = new I18n.IntlDateElement({
      date,
      options: {hour: '2-digit', minute: '2-digit'}
    });
    document.body.append(intlEl.element);
    try {
      expect(intlEl.element.textContent).toBe('20:08');

      I18n.setTimeFormat('h12', true);
      expect(I18n.getTimeFormat()).toBe('h12');
      expect(intlEl.element.textContent).toMatch(/08:08/);
      expect(intlEl.element.textContent).toMatch(/PM/i);

      I18n.setTimeFormat('system', true);
      expect(I18n.getTimeFormat()).toBe('system');
    } finally {
      intlEl.element.remove();
    }
  });

  it('enforces zero stray ad-hoc date/time formatters outside systemDateTime.js', () => {
    const violations = [];
    const files = walkSourceFiles(SRC_DIR);

    for(const filePath of files) {
      const rel = relative(ROOT_DIR, filePath).replaceAll('\\', '/');
      if(rel === 'src/helpers/date/systemDateTime.js') {
        continue;
      }

      const source = readFileSync(filePath, 'utf8');
      const lines = source.split('\n');
      for(let i = 0; i < lines.length; ++i) {
        const line = lines[i];
        if(/\.toLocaleDateString\s*\(/.test(line)) {
          violations.push(`${rel}:${i + 1}: .toLocaleDateString(`);
        }
        if(/\.toLocaleTimeString\s*\(/.test(line)) {
          violations.push(`${rel}:${i + 1}: .toLocaleTimeString(`);
        }
        if(/new\s+Date\([^)]*\)\.toLocaleString\s*\(/.test(line)) {
          violations.push(`${rel}:${i + 1}: new Date(...).toLocaleString(`);
        }
        if(/new\s+Intl\.DateTimeFormat\s*\(/.test(line)) {
          const snippet = lines.slice(i, i + 6).join(' ');
          if(!/resolvedOptions\s*\(/.test(snippet)) {
            violations.push(`${rel}:${i + 1}: new Intl.DateTimeFormat(`);
          }
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
