const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const {execFileSync} = require('child_process');

const LANG_FILE_PATH = path.join(__dirname, 'src', 'lang.js');
const LANG_SIGN_FILE_PATH = path.join(__dirname, 'src', 'langSign.js');
const VERSION_FILE_PATH = path.join(__dirname, 'src', 'langPackLocalVersion.js');
const npmCmd = /^win/.test(process.platform) ? 'npm.cmd' : 'npm';

const defaultPaths = {
  langFilePath: LANG_FILE_PATH,
  langSignFilePath: LANG_SIGN_FILE_PATH,
  versionFilePath: VERSION_FILE_PATH
};

const getCurrentVersion = (versionFilePath = VERSION_FILE_PATH) => {
  const content = fs.readFileSync(versionFilePath, 'utf8');
  const match = content.match(/const langPackLocalVersion = (\d+);/);

  if(!match) {
    throw new Error(`Invalid language-pack version file: ${versionFilePath}`);
  }

  return Number.parseInt(match[1], 10);
};

const updateVersion = (newVersion, versionFilePath = VERSION_FILE_PATH) => {
  fs.writeFileSync(
    versionFilePath,
    `const langPackLocalVersion = ${newVersion};export default langPackLocalVersion;\n`,
    'utf8'
  );
};

const synchronizeGeneratedOutput = () => {
  execFileSync(npmCmd, ['run', 'format-lang'], {
    cwd: __dirname,
    stdio: 'inherit'
  });
};

const getFileHash = (filePath) => {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
};

const getFiles = ({langFilePath, langSignFilePath}) => [
  {path: langFilePath, name: 'lang.js'},
  {path: langSignFilePath, name: 'langSign.js'}
];

const assertFilesExist = (files, versionFilePath) => {
  for(const filePath of [...files.map(file => file.path), versionFilePath]) {
    if(!fs.existsSync(filePath)) {
      throw new Error(`Language source file not found: ${filePath}`);
    }
  }
};

const createChangeTracker = ({files, versionFilePath, generate}) => {
  const hashes = files.map(file => getFileHash(file.path));
  let currentVersion = getCurrentVersion(versionFilePath);

  const checkForChange = (index) => {
    const file = files[index];
    const currentHash = getFileHash(file.path);

    if(currentHash === hashes[index]) return false;

    generate();
    hashes[index] = currentHash;
    currentVersion++;
    updateVersion(currentVersion, versionFilePath);
    console.log(`Language source changed: ${file.name}; version ${currentVersion}`);
    return true;
  };

  return {checkForChange};
};

const resolveOptions = (options = {}) => ({
  ...defaultPaths,
  generate: synchronizeGeneratedOutput,
  debounceMs: 100,
  intervalMs: 1000,
  ...options
});

const prepareWatcher = (options) => {
  const resolved = resolveOptions(options);
  const files = getFiles(resolved);

  assertFilesExist(files, resolved.versionFilePath);
  resolved.generate();

  return {
    ...resolved,
    files,
    tracker: createChangeTracker({
      files,
      versionFilePath: resolved.versionFilePath,
      generate: resolved.generate
    })
  };
};

const watchLangFile = (options) => {
  const state = prepareWatcher(options);
  const timers = new Set();
  const watchers = state.files.map((file, index) => fs.watch(file.path, eventType => {
    if(eventType !== 'change') return;

    const timer = setTimeout(() => {
      timers.delete(timer);
      state.tracker.checkForChange(index);
    }, state.debounceMs);
    timers.add(timer);
  }));

  const close = () => {
    watchers.forEach(watcher => watcher.close());
    timers.forEach(timer => clearTimeout(timer));
    timers.clear();
  };

  watchers.forEach((watcher, index) => watcher.on('error', error => {
    console.error(`Language watcher error (${state.files[index].name}):`, error.message);
  }));

  console.log(`Watching language sources at version ${getCurrentVersion(state.versionFilePath)}`);
  return {close};
};

const watchLangFileWithInterval = (options) => {
  const state = prepareWatcher(options);
  const interval = setInterval(() => {
    state.files.forEach((file, index) => state.tracker.checkForChange(index));
  }, state.intervalMs);

  console.log(`Polling language sources at version ${getCurrentVersion(state.versionFilePath)}`);
  return {close: () => clearInterval(interval)};
};

if(require.main === module) {
  let watcher;

  try {
    watcher = watchLangFile();
  } catch(error) {
    console.warn('Language file watching unavailable; using polling:', error.message);
    watcher = watchLangFileWithInterval();
  }

  const close = () => {
    watcher.close();
    process.exit(0);
  };

  process.on('SIGINT', close);
  process.on('SIGTERM', close);
}

module.exports = {
  getCurrentVersion,
  synchronizeGeneratedOutput,
  updateVersion,
  watchLangFile,
  watchLangFileWithInterval
};
