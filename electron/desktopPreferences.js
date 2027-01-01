const fs = require('node:fs');
const path = require('node:path');

const DESKTOP_PREFS_FILENAME = 'ugram-desktop-prefs.json';

function readDesktopPreferences(file) {
  if(!file || !fs.existsSync(file)) return {};
  try {
    const prefs = JSON.parse(fs.readFileSync(file, 'utf8'));
    return prefs && typeof prefs === 'object' && !Array.isArray(prefs) ? prefs : {};
  } catch(error) {
    console.warn('Failed to read desktop preferences', error);
    return {};
  }
}

function updateDesktopPreferences(file, patch) {
  if(!file) return false;
  const temporary = `${file}.tmp.${process.pid}`;
  try {
    const next = {...readDesktopPreferences(file), ...patch};
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(temporary, JSON.stringify(next, null, 2) + '\n', {mode: 0o600});
    fs.renameSync(temporary, file);
    return true;
  } catch(error) {
    console.warn('Failed to save desktop preferences', error);
    fs.rmSync(temporary, {force: true});
    return false;
  }
}

module.exports = {DESKTOP_PREFS_FILENAME, readDesktopPreferences, updateDesktopPreferences};
