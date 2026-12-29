const fs = require('node:fs');
const fsPromises = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const DESKTOP_PREFS_FILENAME = 'ugram-desktop-prefs.json';
const MAX_RECORDED_DOWNLOADS = 200;

const NATIVE_DOWNLOADS_CHANNELS = Object.freeze({
  getDownloadsDir:    'ugram-downloads-get-dir',
  setDownloadsDir:    'ugram-downloads-set-dir',
  chooseDownloadsDir: 'ugram-downloads-choose-dir',
  saveFileAs:         'ugram-downloads-save-as',
  saveToDownloads:    'ugram-downloads-save-to-dir',
  openFile:           'ugram-downloads-open-file',
  showInFolder:       'ugram-downloads-show-in-folder',
  getHistory:         'ugram-downloads-get-history',
  progress:           'ugram-downloads-progress',
  completed:          'ugram-downloads-completed'
});

function resolveDefaultDownloadsDir(app) {
  if(typeof app?.getPath === 'function') {
    try {
      const dir = app.getPath('downloads');
      if(typeof dir === 'string' && dir.trim()) {
        return path.resolve(dir.trim());
      }
    } catch{}
  }
  return path.join(os.homedir(), 'Downloads');
}

function readJsonObjectSync(filePath) {
  if(typeof filePath !== 'string' || !filePath.trim()) {
    return {};
  }
  try {
    if(!fs.existsSync(filePath)) {
      return {};
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch(error) {
    console.warn(`Failed to read downloads preferences (${filePath}):`, error?.message || error);
    return {};
  }
}

function loadDownloadsPrefs(prefsPath, fallbackDir) {
  const fallback = typeof fallbackDir === 'string' && fallbackDir.trim()
    ? path.resolve(fallbackDir.trim())
    : path.join(os.homedir(), 'Downloads');

  const existing = readJsonObjectSync(prefsPath);
  const savedDir = typeof existing.downloadsDir === 'string' ? existing.downloadsDir.trim() : '';

  return {
    downloadsDir: savedDir ? path.resolve(savedDir) : fallback
  };
}

function saveDownloadsPrefs(prefsPath, downloadsDir) {
  if(typeof prefsPath !== 'string' || !prefsPath.trim()) {
    return false;
  }
  if(typeof downloadsDir !== 'string' || !downloadsDir.trim()) {
    return false;
  }

  const tmpPath = `${prefsPath}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}`;
  try {
    const existing = readJsonObjectSync(prefsPath);
    const nextPrefs = {
      ...existing,
      downloadsDir: path.resolve(downloadsDir.trim())
    };
    fs.mkdirSync(path.dirname(prefsPath), {recursive: true});
    const payload = `${JSON.stringify(nextPrefs, null, 2)}\n`;
    fs.writeFileSync(tmpPath, payload, {encoding: 'utf8', mode: 0o600});
    fs.renameSync(tmpPath, prefsPath);
    return true;
  } catch(error) {
    console.warn(`Failed to save downloads preferences (${prefsPath}):`, error?.message || error);
    try {
      if(fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch{}
    return false;
  }
}

function sanitizeFileName(name) {
  if(typeof name !== 'string' || !name.trim()) {
    return 'download';
  }
  const normalized = name.replace(/\\/g, '/');
  const base = path.posix.basename(normalized).replace(/[\u0000-\u001f<>:"/\\|?*]+/g, '_').trim();
  if(!base || base === '.' || base === '..') {
    return 'download';
  }
  return base;
}

function resolveUniqueDownloadPath(dir, fileName) {
  const safeName = sanitizeFileName(fileName);
  const parsed = path.parse(safeName);
  const stem = parsed.name || 'download';
  const ext = parsed.ext || '';

  let candidate = path.join(dir, safeName);
  let counter = 1;
  while(fs.existsSync(candidate)) {
    candidate = path.join(dir, `${stem} (${counter})${ext}`);
    counter += 1;
  }
  return candidate;
}

function toBuffer(data) {
  if(Buffer.isBuffer(data)) {
    return data;
  }
  if(data instanceof Uint8Array) {
    return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  }
  if(data instanceof ArrayBuffer) {
    return Buffer.from(data);
  }
  if(ArrayBuffer.isView(data)) {
    return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  }
  if(data && typeof data === 'object' && typeof data.base64 === 'string') {
    return Buffer.from(data.base64, 'base64');
  }
  if(typeof data === 'string') {
    return Buffer.from(data, 'utf8');
  }
  return Buffer.alloc(0);
}

async function writeFileAtomic(targetPath, {data, sourcePath} = {}) {
  const dir = path.dirname(targetPath);
  const tmpPath = `${targetPath}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}`;
  await fsPromises.mkdir(dir, {recursive: true});

  try {
    let size = 0;
    if(typeof sourcePath === 'string' && sourcePath.trim()) {
      await fsPromises.copyFile(sourcePath.trim(), tmpPath);
      const stat = await fsPromises.stat(tmpPath);
      size = stat.size;
    } else {
      const buffer = toBuffer(data);
      await fsPromises.writeFile(tmpPath, buffer);
      size = buffer.length;
    }
    await fsPromises.rename(tmpPath, targetPath);
    return {size};
  } catch(error) {
    try {
      await fsPromises.unlink(tmpPath);
    } catch{}
    throw error;
  }
}

function clampProgress(receivedBytes, totalBytes) {
  if(!Number.isFinite(totalBytes) || totalBytes <= 0) {
    return 0;
  }
  if(!Number.isFinite(receivedBytes) || receivedBytes <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(1, receivedBytes / totalBytes));
}

function registerNativeDownloads({
  ipcMain,
  session,
  dialog,
  shell,
  app,
  prefsPath = null,
  onEvent = null
} = {}) {
  const resolvedPrefsPath = prefsPath || (
    typeof app?.getPath === 'function'
      ? path.join(app.getPath('userData'), DESKTOP_PREFS_FILENAME)
      : null
  );
  const fallbackDir = resolveDefaultDownloadsDir(app);
  let currentDownloadsDir = loadDownloadsPrefs(resolvedPrefsPath, fallbackDir).downloadsDir;
  let downloadSeq = 0;
  let destroyed = false;
  const recordedDownloads = [];

  function recordCompleted(entry) {
    recordedDownloads.unshift(entry);
    if(recordedDownloads.length > MAX_RECORDED_DOWNLOADS) {
      recordedDownloads.length = MAX_RECORDED_DOWNLOADS;
    }
  }

  function emitToTarget(webContents, channel, payload) {
    if(webContents && typeof webContents.send === 'function') {
      const isDestroyed = typeof webContents.isDestroyed === 'function' && webContents.isDestroyed();
      if(!isDestroyed) {
        try {
          webContents.send(channel, payload);
        } catch{}
      }
    }
    if(typeof onEvent === 'function') {
      try {
        onEvent(channel, payload);
      } catch{}
    }
  }

  function getDownloadsDir() {
    return currentDownloadsDir;
  }

  function setDownloadsDir(nextDir) {
    if(typeof nextDir !== 'string' || !nextDir.trim()) {
      return {ok: false, downloadsDir: currentDownloadsDir, error: 'Invalid directory path'};
    }
    currentDownloadsDir = path.resolve(nextDir.trim());
    saveDownloadsPrefs(resolvedPrefsPath, currentDownloadsDir);
    return {ok: true, downloadsDir: currentDownloadsDir};
  }

  async function chooseDownloadsDir() {
    if(!dialog || typeof dialog.showOpenDialog !== 'function') {
      return {ok: false, canceled: true, downloadsDir: currentDownloadsDir, error: 'Dialog unavailable'};
    }
    const result = await dialog.showOpenDialog({
      defaultPath: currentDownloadsDir,
      properties: ['openDirectory']
    });
    if(!result || result.canceled || !Array.isArray(result.filePaths) || !result.filePaths[0]) {
      return {ok: false, canceled: true, downloadsDir: currentDownloadsDir};
    }
    currentDownloadsDir = path.resolve(result.filePaths[0]);
    saveDownloadsPrefs(resolvedPrefsPath, currentDownloadsDir);
    return {ok: true, canceled: false, downloadsDir: currentDownloadsDir};
  }

  function commitSavedFile(targetPath, size, options, senderWebContents) {
    const fileName = path.basename(targetPath);
    const timestamp = Date.now();
    const record = {
      id: options.id || `native-save-${++downloadSeq}-${timestamp}`,
      fileName,
      displayName: options.displayName || fileName,
      filePath: targetPath,
      mimeType: options.mimeType || '',
      size,
      receivedBytes: size,
      totalBytes: size,
      progress: 1,
      state: 'completed',
      status: 'completed',
      timestamp,
      completedAt: timestamp,
      ...(options.peerId !== undefined ? {peerId: options.peerId} : {}),
      ...(options.mid !== undefined ? {mid: options.mid} : {})
    };
    recordCompleted(record);
    emitToTarget(senderWebContents, NATIVE_DOWNLOADS_CHANNELS.completed, record);
    return {fileName, record};
  }

  async function saveFileAs(options = {}, senderWebContents = null) {
    if(!dialog || typeof dialog.showSaveDialog !== 'function') {
      return {ok: false, canceled: true, filePath: null, error: 'Dialog unavailable'};
    }
    const safeName = sanitizeFileName(options.fileName || options.displayName || 'download');
    const defaultPath = typeof options.defaultPath === 'string' && options.defaultPath.trim()
      ? options.defaultPath.trim()
      : path.join(currentDownloadsDir, safeName);

    const dialogOptions = {defaultPath};
    if(typeof options.title === 'string' && options.title.trim()) {
      dialogOptions.title = options.title.trim();
    }
    if(Array.isArray(options.filters) && options.filters.length > 0) {
      dialogOptions.filters = options.filters;
    }

    const result = await dialog.showSaveDialog(dialogOptions);
    if(!result || result.canceled || !result.filePath) {
      return {ok: false, canceled: true, filePath: null};
    }

    const targetPath = path.resolve(result.filePath);
    const {size} = await writeFileAtomic(targetPath, {
      data: options.data,
      sourcePath: options.sourcePath
    });
    const {fileName} = commitSavedFile(targetPath, size, options, senderWebContents);

    return {
      ok: true,
      canceled: false,
      filePath: targetPath,
      fileName,
      size
    };
  }

  async function saveToDownloads(options = {}, senderWebContents = null) {
    const safeName = sanitizeFileName(options.fileName || options.displayName || 'download');
    const targetPath = resolveUniqueDownloadPath(currentDownloadsDir, safeName);
    const {size} = await writeFileAtomic(targetPath, {
      data: options.data,
      sourcePath: options.sourcePath
    });
    const {fileName} = commitSavedFile(targetPath, size, options, senderWebContents);

    return {
      ok: true,
      filePath: targetPath,
      fileName,
      size
    };
  }

  async function openFile(filePath) {
    if(typeof filePath !== 'string' || !filePath.trim()) {
      return {ok: false, filePath: null, error: 'Invalid file path'};
    }
    if(!shell || typeof shell.openPath !== 'function') {
      return {ok: false, filePath: filePath.trim(), error: 'Shell unavailable'};
    }
    const trimmed = filePath.trim();
    const errorMessage = await shell.openPath(trimmed);
    return {
      ok: !errorMessage,
      filePath: trimmed,
      error: errorMessage || null
    };
  }

  function showInFolder(filePath) {
    if(typeof filePath !== 'string' || !filePath.trim()) {
      return {ok: false, filePath: null, error: 'Invalid file path'};
    }
    if(!shell || typeof shell.showItemInFolder !== 'function') {
      return {ok: false, filePath: filePath.trim(), error: 'Shell unavailable'};
    }
    const trimmed = filePath.trim();
    if(!path.isAbsolute(trimmed) || !fs.existsSync(trimmed)) {
      return {ok: false, filePath: trimmed, error: 'File not found'};
    }
    shell.showItemInFolder(trimmed);
    return {ok: true, filePath: trimmed};
  }

  function getHistory() {
    return recordedDownloads.map((entry) => ({...entry}));
  }

  function handleWillDownload(_event, item, webContents) {
    if(destroyed || !item) {
      return;
    }

    const id = `native-${++downloadSeq}-${Date.now()}`;
    const rawFileName = typeof item.getFilename === 'function' ? item.getFilename() : 'download';
    const fileName = sanitizeFileName(rawFileName);
    const mimeType = typeof item.getMimeType === 'function' ? (item.getMimeType() || '') : '';
    const url = typeof item.getURL === 'function' ? (item.getURL() || '') : '';
    const timestamp = Date.now();

    let assignedSavePath = typeof item.getSavePath === 'function' ? item.getSavePath() : '';
    if(!assignedSavePath) {
      try {
        fs.mkdirSync(currentDownloadsDir, {recursive: true});
      } catch{}
      assignedSavePath = resolveUniqueDownloadPath(currentDownloadsDir, fileName);
      if(typeof item.setSavePath === 'function') {
        item.setSavePath(assignedSavePath);
      }
    }

    const buildPayload = (state, overrides = {}) => {
      const receivedBytes = typeof item.getReceivedBytes === 'function' ? (Number(item.getReceivedBytes()) || 0) : 0;
      const totalBytes = typeof item.getTotalBytes === 'function' ? (Number(item.getTotalBytes()) || 0) : 0;
      const savePath = (typeof item.getSavePath === 'function' && item.getSavePath()) || assignedSavePath;
      const resolvedFileName = savePath ? path.basename(savePath) : fileName;
      const status = state === 'completed'
        ? 'completed'
        : state === 'cancelled'
          ? 'canceled'
          : state === 'interrupted'
            ? 'failed'
            : 'downloading';
      return {
        id,
        fileName: resolvedFileName,
        displayName: fileName,
        filePath: savePath || null,
        mimeType,
        url,
        receivedBytes,
        totalBytes,
        size: totalBytes > 0 ? totalBytes : receivedBytes,
        progress: state === 'completed' ? 1 : clampProgress(receivedBytes, totalBytes),
        state,
        status,
        timestamp,
        ...overrides
      };
    };

    if(typeof item.on === 'function') {
      item.on('updated', (_ev, state) => {
        if(destroyed) {
          return;
        }
        emitToTarget(webContents, NATIVE_DOWNLOADS_CHANNELS.progress, buildPayload(state || 'progressing'));
      });
    }

    const onDone = (_ev, state) => {
      if(destroyed) {
        return;
      }
      const completedAt = Date.now();
      const payload = buildPayload(state || 'completed', {completedAt});
      if(state === 'completed') {
        recordCompleted(payload);
      }
      emitToTarget(webContents, NATIVE_DOWNLOADS_CHANNELS.completed, payload);
    };

    if(typeof item.once === 'function') {
      item.once('done', onDone);
    } else if(typeof item.on === 'function') {
      item.on('done', onDone);
    }
  }

  const targetSession = session?.defaultSession || session;
  if(targetSession && typeof targetSession.on === 'function') {
    targetSession.on('will-download', handleWillDownload);
  }

  const registeredChannels = [];
  if(ipcMain && typeof ipcMain.handle === 'function') {
    const bind = (channel, handler) => {
      ipcMain.handle(channel, handler);
      registeredChannels.push(channel);
    };
    bind(NATIVE_DOWNLOADS_CHANNELS.getDownloadsDir, () => ({downloadsDir: getDownloadsDir()}));
    bind(NATIVE_DOWNLOADS_CHANNELS.setDownloadsDir, (_event, dir) => setDownloadsDir(dir));
    bind(NATIVE_DOWNLOADS_CHANNELS.chooseDownloadsDir, () => chooseDownloadsDir());
    bind(NATIVE_DOWNLOADS_CHANNELS.saveFileAs, (event, options) => saveFileAs(options, event?.sender || null));
    bind(NATIVE_DOWNLOADS_CHANNELS.saveToDownloads, (event, options) => saveToDownloads(options, event?.sender || null));
    bind(NATIVE_DOWNLOADS_CHANNELS.openFile, (_event, filePath) => openFile(filePath));
    bind(NATIVE_DOWNLOADS_CHANNELS.showInFolder, (_event, filePath) => showInFolder(filePath));
    bind(NATIVE_DOWNLOADS_CHANNELS.getHistory, () => getHistory());
  }

  function destroy() {
    if(destroyed) {
      return;
    }
    destroyed = true;
    if(targetSession && typeof targetSession.removeListener === 'function') {
      targetSession.removeListener('will-download', handleWillDownload);
    }
    if(ipcMain && typeof ipcMain.removeHandler === 'function') {
      for(const channel of registeredChannels) {
        ipcMain.removeHandler(channel);
      }
    }
    registeredChannels.length = 0;
  }

  return {
    channels: NATIVE_DOWNLOADS_CHANNELS,
    getDownloadsDir,
    setDownloadsDir,
    chooseDownloadsDir,
    saveFileAs,
    saveToDownloads,
    openFile,
    showInFolder,
    getHistory,
    destroy
  };
}

module.exports = {
  DESKTOP_PREFS_FILENAME,
  NATIVE_DOWNLOADS_CHANNELS,
  loadDownloadsPrefs,
  registerNativeDownloads,
  resolveUniqueDownloadPath,
  sanitizeFileName,
  saveDownloadsPrefs
};
