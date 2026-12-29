const {execFileSync: defaultExecFileSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const SYSTEM_LOCALE_CHANNELS = Object.freeze({
  getSync: 'ugram-system-locale-get-sync',
  get: 'ugram-system-locale-get'
});

function normalizePosixLocaleToBcp47(raw) {
  if(typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if(!trimmed) {
    return null;
  }
  const withoutEncoding = trimmed.split('.')[0];
  const [basePart, modifierPart] = withoutEncoding.split('@');
  const upper = basePart.toUpperCase();
  if(!basePart || upper === 'C' || upper === 'POSIX') {
    return null;
  }
  const parts = basePart.split('_').filter(Boolean);
  if(modifierPart) {
    const mod = modifierPart.toLowerCase();
    const script = mod === 'latin' ? 'Latn' : (mod === 'cyrillic' ? 'Cyrl' : null);
    if(script) {
      parts.splice(1, 0, script);
    }
  }
  const candidate = parts.join('-');
  try {
    const canonical = Intl.getCanonicalLocales(candidate);
    return canonical[0] || null;
  } catch(_err) {
    return null;
  }
}

function parsePlasmaLocaleRc(content) {
  if(typeof content !== 'string' || !content) {
    return {};
  }
  const result = {};
  let inFormats = false;
  for(const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if(!line || line.startsWith('#') || line.startsWith(';')) {
      continue;
    }
    if(line.startsWith('[') && line.endsWith(']')) {
      inFormats = line.slice(1, -1).trim() === 'Formats';
      continue;
    }
    if(!inFormats) {
      continue;
    }
    const eqIdx = line.indexOf('=');
    if(eqIdx <= 0) {
      continue;
    }
    const key = line.slice(0, eqIdx).trim();
    const value = line.slice(eqIdx + 1).trim();
    if(value) {
      result[key] = value;
    }
  }
  return result;
}

function inferHourCycleFromLocale(locale) {
  try {
    const resolved = new Intl.DateTimeFormat(locale || undefined, {
      hour: 'numeric',
      minute: '2-digit'
    }).resolvedOptions();
    if(resolved.hourCycle === 'h11' || resolved.hourCycle === 'h12') {
      return 'h12';
    }
    if(resolved.hourCycle === 'h23' || resolved.hourCycle === 'h24') {
      return 'h23';
    }
    if(typeof resolved.hour12 === 'boolean') {
      return resolved.hour12 ? 'h12' : 'h23';
    }
  } catch(_err) {
    // Fall back safely.
  }
  return 'h23';
}

function readGnomeClockHourCycle({env, execFileSync}) {
  const desktop = String(env?.XDG_CURRENT_DESKTOP || env?.DESKTOP_SESSION || '').toLowerCase();
  if(desktop && !/(gnome|ubuntu|unity|cinnamon|mate|pantheon|budgie|xfce|pop)/.test(desktop)) {
    return null;
  }
  try {
    const out = String(execFileSync('gsettings', ['get', 'org.gnome.desktop.interface', 'clock-format'], {
      encoding: 'utf8',
      timeout: 250,
      stdio: ['ignore', 'pipe', 'ignore']
    }) || '').trim().replace(/^['"]|['"]$/g, '');
    if(out === '24h') {
      return 'h23';
    }
    if(out === '12h') {
      return 'h12';
    }
  } catch(_err) {
    // gsettings not installed or schema absent.
  }
  return null;
}

function resolveLinuxSystemFormatting({
  env = process.env,
  homeDir = os.homedir(),
  readFileSync = fs.readFileSync,
  execFileSync = defaultExecFileSync,
  app = null
} = {}) {
  let plasmaFormats = {};
  if(homeDir) {
    try {
      const rcPath = path.join(homeDir, '.config', 'plasma-localerc');
      plasmaFormats = parsePlasmaLocaleRc(readFileSync(rcPath, 'utf8'));
    } catch(_err) {
      // plasma-localerc absent on non-KDE systems.
    }
  }

  const candidates = [
    {value: env?.LC_TIME, source: 'env:LC_TIME'},
    {value: plasmaFormats.LC_TIME, source: 'kde:LC_TIME'},
    {value: env?.LC_ALL, source: 'env:LC_ALL'},
    {value: plasmaFormats.LANG, source: 'kde:LANG'},
    {value: env?.LANG, source: 'env:LANG'},
    {value: app?.getSystemLocale?.(), source: 'electron:getSystemLocale'},
    {value: app?.getLocale?.(), source: 'electron:getLocale'}
  ];

  let locale = null;
  let source = 'intl:default';
  for(const candidate of candidates) {
    const normalized = normalizePosixLocaleToBcp47(candidate.value);
    if(normalized) {
      locale = normalized;
      source = candidate.source;
      break;
    }
  }

  if(!locale) {
    try {
      locale = new Intl.DateTimeFormat().resolvedOptions().locale || null;
    } catch(_err) {
      locale = null;
    }
  }

  const gnomeHourCycle = readGnomeClockHourCycle({env, execFileSync});
  const hourCycle = gnomeHourCycle || inferHourCycleFromLocale(locale);

  return Object.freeze({
    locale,
    hourCycle,
    platform: 'linux',
    source: gnomeHourCycle ? `${source}+gnome:clock-format` : source
  });
}

function resolveMacOSSystemFormatting({app = null, systemPreferences = null} = {}) {
  const candidates = [
    {value: app?.getSystemLocale?.(), source: 'electron:getSystemLocale'},
    {value: app?.getPreferredSystemLanguages?.()?.[0], source: 'electron:getPreferredSystemLanguages'},
    {value: app?.getLocale?.(), source: 'electron:getLocale'}
  ];

  let locale = null;
  let source = 'intl:default';
  for(const candidate of candidates) {
    const normalized = normalizePosixLocaleToBcp47(candidate.value);
    if(normalized) {
      locale = normalized;
      source = candidate.source;
      break;
    }
  }

  if(!locale) {
    try {
      locale = new Intl.DateTimeFormat().resolvedOptions().locale || null;
    } catch(_err) {
      locale = null;
    }
  }

  let hourCycle = null;
  try {
    if(typeof systemPreferences?.getUserDefault === 'function') {
      if(systemPreferences.getUserDefault('AppleICUForce24HourTime', 'boolean') === true) {
        hourCycle = 'h23';
      } else if(systemPreferences.getUserDefault('AppleICUForce12HourTime', 'boolean') === true) {
        hourCycle = 'h12';
      }
    }
  } catch(_err) {
    // Ignore macOS user defaults probe errors.
  }

  return Object.freeze({
    locale,
    hourCycle: hourCycle || inferHourCycleFromLocale(locale),
    platform: 'darwin',
    source: hourCycle ? `${source}+macos:AppleICUForceHourTime` : source
  });
}

function resolveWindowsSystemFormatting({app = null} = {}) {
  const candidates = [
    {value: app?.getSystemLocale?.(), source: 'electron:getSystemLocale'},
    {value: app?.getLocale?.(), source: 'electron:getLocale'}
  ];

  let locale = null;
  let source = 'intl:default';
  for(const candidate of candidates) {
    const normalized = normalizePosixLocaleToBcp47(candidate.value);
    if(normalized) {
      locale = normalized;
      source = candidate.source;
      break;
    }
  }

  if(!locale) {
    try {
      locale = new Intl.DateTimeFormat().resolvedOptions().locale || null;
    } catch(_err) {
      locale = null;
    }
  }

  return Object.freeze({
    locale,
    hourCycle: inferHourCycleFromLocale(locale),
    platform: 'win32',
    source
  });
}

function resolveSystemLocaleFormatting(deps = {}) {
  const platform = deps.platform || process.platform;
  if(platform === 'linux') {
    return resolveLinuxSystemFormatting(deps);
  }
  if(platform === 'darwin') {
    return resolveMacOSSystemFormatting(deps);
  }
  if(platform === 'win32') {
    return resolveWindowsSystemFormatting(deps);
  }
  let locale = null;
  try {
    locale = new Intl.DateTimeFormat().resolvedOptions().locale || null;
  } catch(_err) {
    locale = null;
  }
  return Object.freeze({
    locale,
    hourCycle: inferHourCycleFromLocale(locale),
    platform,
    source: 'intl:default'
  });
}

function registerSystemLocaleIpc({ipcMain, app, systemPreferences, ...deps} = {}) {
  const getFormatting = () => resolveSystemLocaleFormatting({app, systemPreferences, ...deps});
  const cached = getFormatting();

  const onGetSync = (event) => {
    event.returnValue = cached;
  };

  ipcMain?.on?.(SYSTEM_LOCALE_CHANNELS.getSync, onGetSync);
  ipcMain?.handle?.(SYSTEM_LOCALE_CHANNELS.get, () => getFormatting());

  return {
    getFormatting,
    destroy() {
      ipcMain?.removeListener?.(SYSTEM_LOCALE_CHANNELS.getSync, onGetSync);
      ipcMain?.removeHandler?.(SYSTEM_LOCALE_CHANNELS.get);
    }
  };
}

module.exports = {
  SYSTEM_LOCALE_CHANNELS,
  normalizePosixLocaleToBcp47,
  parsePlasmaLocaleRc,
  inferHourCycleFromLocale,
  resolveLinuxSystemFormatting,
  resolveMacOSSystemFormatting,
  resolveWindowsSystemFormatting,
  resolveSystemLocaleFormatting,
  registerSystemLocaleIpc
};
