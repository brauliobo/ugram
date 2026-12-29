import {describe, expect, it, vi} from 'vitest';
import {
  normalizePosixLocaleToBcp47,
  parsePlasmaLocaleRc,
  resolveLinuxSystemFormatting,
  resolveMacOSSystemFormatting,
  resolveWindowsSystemFormatting,
  registerSystemLocaleIpc,
  SYSTEM_LOCALE_CHANNELS
} from './systemLocale';

describe('electron/systemLocale', () => {
  it('normalizes POSIX locale strings to canonical BCP-47 tags', () => {
    expect(normalizePosixLocaleToBcp47('pt_BR.UTF-8')).toBe('pt-BR');
    expect(normalizePosixLocaleToBcp47('pt_BR.utf8')).toBe('pt-BR');
    expect(normalizePosixLocaleToBcp47('en_GB.UTF-8@euro')).toBe('en-GB');
    expect(normalizePosixLocaleToBcp47('sr_RS@latin')).toBe('sr-Latn-RS');
    expect(normalizePosixLocaleToBcp47('C')).toBeNull();
    expect(normalizePosixLocaleToBcp47('POSIX')).toBeNull();
    expect(normalizePosixLocaleToBcp47('')).toBeNull();
  });

  it('parses KDE plasma-localerc [Formats] section cleanly', () => {
    const content = [
      '[Translations]',
      'LANGUAGE=en_US',
      '[Formats]',
      'LANG=pt_BR.utf8',
      'LC_TIME=en_DK.UTF-8'
    ].join('\n');
    expect(parsePlasmaLocaleRc(content)).toEqual({
      LANG: 'pt_BR.utf8',
      LC_TIME: 'en_DK.UTF-8'
    });
  });

  it('prefers LC_TIME over LANG on Linux and reads KDE plasma-localerc', () => {
    const res = resolveLinuxSystemFormatting({
      env: {LANG: 'en_US.UTF-8', XDG_CURRENT_DESKTOP: 'KDE'},
      homeDir: '/home/tester',
      readFileSync: () => '[Formats]\nLANG=pt_BR.utf8\n',
      execFileSync: vi.fn()
    });
    expect(res.locale).toBe('pt-BR');
    expect(res.hourCycle).toBe('h23');
    expect(res.source).toBe('kde:LANG');
  });

  it('respects GNOME 24h clock-format override even with en_US locale', () => {
    const res = resolveLinuxSystemFormatting({
      env: {LANG: 'en_US.UTF-8', XDG_CURRENT_DESKTOP: 'ubuntu:GNOME'},
      homeDir: '/home/tester',
      readFileSync: () => { throw new Error('ENOENT'); },
      execFileSync: () => "'24h'\n"
    });
    expect(res.locale).toBe('en-US');
    expect(res.hourCycle).toBe('h23');
    expect(res.source).toContain('gnome:clock-format');
  });

  it('respects macOS AppleICUForce24HourTime user default', () => {
    const res = resolveMacOSSystemFormatting({
      app: {getSystemLocale: () => 'en-US'},
      systemPreferences: {
        getUserDefault: (key) => key === 'AppleICUForce24HourTime'
      }
    });
    expect(res.locale).toBe('en-US');
    expect(res.hourCycle).toBe('h23');
    expect(res.platform).toBe('darwin');
  });

  it('resolves Windows system locale via Electron app.getSystemLocale', () => {
    const res = resolveWindowsSystemFormatting({
      app: {getSystemLocale: () => 'pt-BR'}
    });
    expect(res.locale).toBe('pt-BR');
    expect(res.hourCycle).toBe('h23');
    expect(res.platform).toBe('win32');
  });

  it('registers sync and async IPC handlers cleanly', () => {
    const onHandlers = new Map();
    const handleHandlers = new Map();
    const ipcMain = {
      on: (ch, fn) => onHandlers.set(ch, fn),
      removeListener: (ch) => onHandlers.delete(ch),
      handle: (ch, fn) => handleHandlers.set(ch, fn),
      removeHandler: (ch) => handleHandlers.delete(ch)
    };
    const mgr = registerSystemLocaleIpc({
      ipcMain,
      platform: 'linux',
      env: {LC_TIME: 'pt_BR.UTF-8', XDG_CURRENT_DESKTOP: 'KDE'},
      homeDir: '',
      execFileSync: vi.fn()
    });
    const event = {};
    onHandlers.get(SYSTEM_LOCALE_CHANNELS.getSync)(event);
    expect(event.returnValue.locale).toBe('pt-BR');
    expect(event.returnValue.hourCycle).toBe('h23');
    mgr.destroy();
    expect(onHandlers.size).toBe(0);
    expect(handleHandlers.size).toBe(0);
  });
});
