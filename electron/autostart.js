const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const LINUX_AUTOSTART_FILENAME = 'ugram.desktop';

function quoteDesktopExecArg(arg) {
  const str = String(arg || '');
  if(!str) {
    return '""';
  }
  if(!/[\s"'\\`$;&|<>()?*~#]/.test(str)) {
    return str;
  }
  const escaped = str.replace(/([\\"`$])/g, '\\$1');
  return `"${escaped}"`;
}

function getLinuxAutostartPath({env = process.env, homedir = os.homedir()} = {}) {
  const xdgConfigHome = typeof env?.XDG_CONFIG_HOME === 'string' && env.XDG_CONFIG_HOME.trim()
    ? env.XDG_CONFIG_HOME.trim()
    : path.join(homedir, '.config');

  return path.join(xdgConfigHome, 'autostart', LINUX_AUTOSTART_FILENAME);
}

function buildLinuxDesktopEntry({
  execPath = process.execPath,
  args = [],
  name = 'Ugram',
  comment = 'Ugram Desktop Messenger',
  icon = 'ugram'
} = {}) {
  const execParts = [quoteDesktopExecArg(execPath)];
  if(Array.isArray(args)) {
    for(const arg of args) {
      if(typeof arg === 'string' && arg.length > 0) {
        execParts.push(quoteDesktopExecArg(arg));
      }
    }
  }

  return [
    '[Desktop Entry]',
    'Type=Application',
    'Version=1.0',
    `Name=${name}`,
    `Comment=${comment}`,
    `Exec=${execParts.join(' ')}`,
    `Icon=${icon}`,
    'Terminal=false',
    'Categories=Network;InstantMessaging;Chat;',
    'StartupWMClass=ugram',
    'X-GNOME-Autostart-enabled=true',
    ''
  ].join('\n');
}

function isLinuxDesktopEntryEnabled(content) {
  if(typeof content !== 'string' || !content.trim()) {
    return false;
  }

  const lines = content.split(/\r?\n/);
  for(const rawLine of lines) {
    const line = rawLine.trim();
    if(!line || line.startsWith('#')) {
      continue;
    }
    if(/^Hidden\s*=\s*true$/i.test(line)) {
      return false;
    }
    if(/^X-GNOME-Autostart-enabled\s*=\s*false$/i.test(line)) {
      return false;
    }
  }

  return true;
}

function createAutostartManager({
  app = null,
  platform = process.platform,
  env = process.env,
  homedir = os.homedir(),
  execPath = process.execPath,
  argv = process.argv,
  defaultApp = Boolean(process.defaultApp),
  desktopEntryPath = null,
  fsImpl = fs
} = {}) {
  function getDesktopEntryPath() {
    if(typeof desktopEntryPath === 'string' && desktopEntryPath.trim()) {
      return desktopEntryPath.trim();
    }
    return getLinuxAutostartPath({env, homedir});
  }

  function isEnabled() {
    if(platform === 'linux') {
      const entryPath = getDesktopEntryPath();
      try {
        if(!fsImpl.existsSync(entryPath)) {
          return false;
        }
        const content = fsImpl.readFileSync(entryPath, 'utf8');
        return isLinuxDesktopEntryEnabled(content);
      } catch(error) {
        console.warn(`Failed to inspect Linux autostart entry (${entryPath}):`, error?.message || error);
        return false;
      }
    }

    if(app && typeof app.getLoginItemSettings === 'function') {
      try {
        return Boolean(app.getLoginItemSettings()?.openAtLogin);
      } catch(error) {
        console.warn('Failed to query OS login item settings:', error?.message || error);
        return false;
      }
    }

    return false;
  }

  function setEnabled(enabled) {
    const next = Boolean(enabled);

    if(platform === 'linux') {
      const entryPath = getDesktopEntryPath();
      try {
        if(next) {
          fsImpl.mkdirSync(path.dirname(entryPath), {recursive: true});
          const effectiveExec = typeof env?.APPIMAGE === 'string' && env.APPIMAGE.trim()
            ? env.APPIMAGE.trim()
            : execPath;
          const extraArgs = defaultApp && !env?.APPIMAGE && Array.isArray(argv) && argv.length >= 2 && argv[1]
            ? [path.resolve(argv[1])]
            : [];
          const content = buildLinuxDesktopEntry({
            execPath: effectiveExec,
            args:     extraArgs
          });
          fsImpl.writeFileSync(entryPath, content, {encoding: 'utf8', mode: 0o644});
          return true;
        }

        if(fsImpl.existsSync(entryPath)) {
          fsImpl.unlinkSync(entryPath);
        }
        return false;
      } catch(error) {
        console.warn(`Failed to update Linux autostart entry (${entryPath}):`, error?.message || error);
        return isEnabled();
      }
    }

    if(app && typeof app.setLoginItemSettings === 'function') {
      try {
        app.setLoginItemSettings({openAtLogin: next});
      } catch(error) {
        console.warn('Failed to update OS login item settings:', error?.message || error);
      }
    }

    if(app && typeof app.getLoginItemSettings === 'function') {
      return isEnabled();
    }

    return next;
  }

  return {
    getDesktopEntryPath,
    isEnabled,
    platform,
    setEnabled
  };
}

module.exports = {
  buildLinuxDesktopEntry,
  createAutostartManager,
  getLinuxAutostartPath,
  isLinuxDesktopEntryEnabled,
  LINUX_AUTOSTART_FILENAME,
  quoteDesktopExecArg
};
