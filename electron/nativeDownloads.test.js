// @vitest-environment node

import {EventEmitter} from 'node:events';
import {mkdtemp, readFile, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {describe, expect, it, vi} from 'vitest';

const {
  NATIVE_DOWNLOADS_CHANNELS,
  loadDownloadsPrefs,
  registerNativeDownloads,
  resolveUniqueDownloadPath,
  sanitizeFileName
} = require('./nativeDownloads');

function createIpcMainMock() {
  const handlers = new Map();
  return {
    handlers,
    handle: vi.fn((channel, handler) => {
      handlers.set(channel, handler);
    }),
    removeHandler: vi.fn((channel) => {
      handlers.delete(channel);
    }),
    async invoke(channel, ...args) {
      const handler = handlers.get(channel);
      if(!handler) {
        throw new Error(`No IPC handler registered for ${channel}`);
      }
      return await handler({sender: null}, ...args);
    }
  };
}

function createSessionMock() {
  const defaultSession = new EventEmitter();
  return {defaultSession};
}

function createDownloadItemMock({
  fileName = 'report.pdf',
  mimeType = 'application/pdf',
  url = 'https://example.com/report.pdf',
  totalBytes = 1000
} = {}) {
  const item = new EventEmitter();
  let savePath = '';
  let receivedBytes = 0;

  item.getFilename = vi.fn(() => fileName);
  item.getMimeType = vi.fn(() => mimeType);
  item.getURL = vi.fn(() => url);
  item.getTotalBytes = vi.fn(() => totalBytes);
  item.getReceivedBytes = vi.fn(() => receivedBytes);
  item.getSavePath = vi.fn(() => savePath);
  item.setSavePath = vi.fn((nextPath) => {
    savePath = nextPath;
  });
  item.setReceivedBytes = (bytes) => {
    receivedBytes = bytes;
  };
  return item;
}

async function createTempEnv() {
  const root = await mkdtemp(path.join(tmpdir(), 'ugram-native-downloads-'));
  const defaultDownloadsDir = path.join(root, 'Downloads');
  const prefsPath = path.join(root, 'ugram-desktop-prefs.json');
  return {root, defaultDownloadsDir, prefsPath};
}

describe('electron/nativeDownloads', () => {
  it('defaults downloadsDir to app.getPath("downloads"), persists chooseDownloadsDir, and preserves existing desktop prefs', async() => {
    const {root, defaultDownloadsDir, prefsPath} = await createTempEnv();
    const customDir = path.join(root, 'CustomDownloads');
    await writeFile(prefsPath, JSON.stringify({closeToTray: false}, null, 2));

    const ipcMain = createIpcMainMock();
    const session = createSessionMock();
    const dialog = {
      showOpenDialog: vi.fn(async() => ({canceled: false, filePaths: [customDir]})),
      showSaveDialog: vi.fn(async() => ({canceled: true}))
    };
    const shell = {
      openPath: vi.fn(async() => ''),
      showItemInFolder: vi.fn()
    };
    const app = {
      getPath: vi.fn((name) => name === 'downloads' ? defaultDownloadsDir : root)
    };

    const manager = registerNativeDownloads({
      ipcMain,
      session,
      dialog,
      shell,
      app,
      prefsPath
    });

    expect(manager.getDownloadsDir()).toBe(defaultDownloadsDir);
    expect(await ipcMain.invoke(NATIVE_DOWNLOADS_CHANNELS.getDownloadsDir)).toEqual({
      downloadsDir: defaultDownloadsDir
    });

    const chosen = await ipcMain.invoke(NATIVE_DOWNLOADS_CHANNELS.chooseDownloadsDir);
    expect(dialog.showOpenDialog).toHaveBeenCalledWith({
      defaultPath: defaultDownloadsDir,
      properties: ['openDirectory']
    });
    expect(chosen).toEqual({
      ok: true,
      canceled: false,
      downloadsDir: customDir
    });
    expect(manager.getDownloadsDir()).toBe(customDir);

    // Persisted alongside existing closeToTray setting
    const savedJson = JSON.parse(await readFile(prefsPath, 'utf8'));
    expect(savedJson).toEqual({
      closeToTray: false,
      downloadsDir: customDir
    });

    // Reloading prefs restores customDir
    expect(loadDownloadsPrefs(prefsPath, defaultDownloadsDir)).toEqual({
      downloadsDir: customDir
    });

    // Canceled dialog keeps previous directory
    dialog.showOpenDialog.mockResolvedValueOnce({canceled: true, filePaths: []});
    const canceled = await manager.chooseDownloadsDir();
    expect(canceled).toEqual({
      ok: false,
      canceled: true,
      downloadsDir: customDir
    });
    expect(manager.getDownloadsDir()).toBe(customDir);

    manager.destroy();
    expect(ipcMain.handlers.size).toBe(0);
    expect(session.defaultSession.listenerCount('will-download')).toBe(0);
  });

  it('supports saveFileAs with atomic write, openFile, and showInFolder', async() => {
    const {root, defaultDownloadsDir, prefsPath} = await createTempEnv();
    const targetPath = path.join(root, 'nested', 'saved-note.txt');

    const ipcMain = createIpcMainMock();
    const session = createSessionMock();
    const dialog = {
      showOpenDialog: vi.fn(async() => ({canceled: true, filePaths: []})),
      showSaveDialog: vi.fn(async() => ({canceled: false, filePath: targetPath}))
    };
    const shell = {
      openPath: vi.fn(async() => ''),
      showItemInFolder: vi.fn()
    };
    const app = {
      getPath: vi.fn((name) => name === 'downloads' ? defaultDownloadsDir : root)
    };
    const emitted = [];

    const manager = registerNativeDownloads({
      ipcMain,
      session,
      dialog,
      shell,
      app,
      prefsPath,
      onEvent: (channel, payload) => emitted.push({channel, payload})
    });

    const saveResult = await ipcMain.invoke(NATIVE_DOWNLOADS_CHANNELS.saveFileAs, {
      fileName: 'note.txt',
      data: new Uint8Array(Buffer.from('hello ugram downloads')),
      mimeType: 'text/plain'
    });
    expect(saveResult).toMatchObject({
      ok: true,
      canceled: false,
      filePath: targetPath,
      fileName: 'saved-note.txt',
      size: 21
    });
    expect(await readFile(targetPath, 'utf8')).toBe('hello ugram downloads');
    expect(emitted).toHaveLength(1);
    expect(emitted[0].channel).toBe(NATIVE_DOWNLOADS_CHANNELS.completed);
    expect(emitted[0].payload.filePath).toBe(targetPath);

    // openFile success
    const openRes = await ipcMain.invoke(NATIVE_DOWNLOADS_CHANNELS.openFile, targetPath);
    expect(shell.openPath).toHaveBeenCalledWith(targetPath);
    expect(openRes).toEqual({ok: true, filePath: targetPath, error: null});

    // openFile OS error propagation
    shell.openPath.mockResolvedValueOnce('No application associated');
    const openErr = await ipcMain.invoke(NATIVE_DOWNLOADS_CHANNELS.openFile, targetPath);
    expect(openErr).toEqual({ok: false, filePath: targetPath, error: 'No application associated'});

    // showInFolder
    const showRes = await ipcMain.invoke(NATIVE_DOWNLOADS_CHANNELS.showInFolder, targetPath);
    expect(shell.showItemInFolder).toHaveBeenCalledWith(targetPath);
    expect(showRes).toEqual({ok: true, filePath: targetPath});

    // showInFolder rejects relative filenames and non-existent absolute paths
    shell.showItemInFolder.mockClear();
    const relRes = await ipcMain.invoke(NATIVE_DOWNLOADS_CHANNELS.showInFolder, 'saved-note.txt');
    expect(relRes).toEqual({ok: false, filePath: 'saved-note.txt', error: 'File not found'});
    const missingPath = path.join(root, 'does-not-exist.jpg');
    const missingRes = await ipcMain.invoke(NATIVE_DOWNLOADS_CHANNELS.showInFolder, missingPath);
    expect(missingRes).toEqual({ok: false, filePath: missingPath, error: 'File not found'});
    expect(shell.showItemInFolder).not.toHaveBeenCalled();

    manager.destroy();
  });

  it('supports saveToDownloads with atomic write, collision avoidance, history recording, and showInFolder reveal', async() => {
    const {root, defaultDownloadsDir, prefsPath} = await createTempEnv();
    const ipcMain = createIpcMainMock();
    const session = createSessionMock();
    const dialog = {
      showOpenDialog: vi.fn(),
      showSaveDialog: vi.fn()
    };
    const shell = {
      openPath: vi.fn(async() => ''),
      showItemInFolder: vi.fn()
    };
    const app = {
      getPath: vi.fn((name) => name === 'downloads' ? defaultDownloadsDir : root)
    };
    const emitted = [];

    const manager = registerNativeDownloads({
      ipcMain,
      session,
      dialog,
      shell,
      app,
      prefsPath,
      onEvent: (channel, payload) => emitted.push({channel, payload})
    });

    const first = await ipcMain.invoke(NATIVE_DOWNLOADS_CHANNELS.saveToDownloads, {
      fileName: 'photo_42.jpg',
      displayName: 'photo_42.jpg',
      mimeType: 'image/jpeg',
      peerId: 1001,
      mid: 55,
      data: new Uint8Array(Buffer.from('jpeg-bytes-1'))
    });

    const expectedFirstPath = path.join(defaultDownloadsDir, 'photo_42.jpg');
    expect(first).toEqual({
      ok: true,
      filePath: expectedFirstPath,
      fileName: 'photo_42.jpg',
      size: 12
    });
    expect(await readFile(expectedFirstPath, 'utf8')).toBe('jpeg-bytes-1');
    expect(emitted).toHaveLength(1);
    expect(emitted[0].channel).toBe(NATIVE_DOWNLOADS_CHANNELS.completed);
    expect(emitted[0].payload).toMatchObject({
      fileName: 'photo_42.jpg',
      filePath: expectedFirstPath,
      peerId: 1001,
      mid: 55,
      status: 'completed'
    });

    // Second save with same name avoids overwriting
    const second = await ipcMain.invoke(NATIVE_DOWNLOADS_CHANNELS.saveToDownloads, {
      fileName: 'photo_42.jpg',
      data: new Uint8Array(Buffer.from('jpeg-bytes-2'))
    });
    const expectedSecondPath = path.join(defaultDownloadsDir, 'photo_42 (1).jpg');
    expect(second).toEqual({
      ok: true,
      filePath: expectedSecondPath,
      fileName: 'photo_42 (1).jpg',
      size: 12
    });
    expect(await readFile(expectedSecondPath, 'utf8')).toBe('jpeg-bytes-2');

    // Recorded in history and revealable with showInFolder
    const history = await ipcMain.invoke(NATIVE_DOWNLOADS_CHANNELS.getHistory);
    expect(history).toHaveLength(2);
    expect(history[0].filePath).toBe(expectedSecondPath);
    expect(history[1].filePath).toBe(expectedFirstPath);

    const showRes = await ipcMain.invoke(NATIVE_DOWNLOADS_CHANNELS.showInFolder, expectedFirstPath);
    expect(showRes).toEqual({ok: true, filePath: expectedFirstPath});
    expect(shell.showItemInFolder).toHaveBeenCalledWith(expectedFirstPath);

    manager.destroy();
  });

  it('intercepts session will-download, avoids overwriting collisions, emits progress & completion, and records history', async() => {
    const {root, defaultDownloadsDir, prefsPath} = await createTempEnv();
    const ipcMain = createIpcMainMock();
    const session = createSessionMock();
    const dialog = {
      showOpenDialog: vi.fn(),
      showSaveDialog: vi.fn()
    };
    const shell = {
      openPath: vi.fn(async() => ''),
      showItemInFolder: vi.fn()
    };
    const app = {
      getPath: vi.fn((name) => name === 'downloads' ? defaultDownloadsDir : root)
    };

    const webContents = {
      isDestroyed: vi.fn(() => false),
      send: vi.fn()
    };

    const manager = registerNativeDownloads({
      ipcMain,
      session,
      dialog,
      shell,
      app,
      prefsPath
    });

    const item = createDownloadItemMock({
      fileName: '../../evil/quarterly.pdf',
      mimeType: 'application/pdf',
      totalBytes: 2000
    });

    session.defaultSession.emit('will-download', {}, item, webContents);

    const expectedPath = path.join(defaultDownloadsDir, 'quarterly.pdf');
    expect(item.setSavePath).toHaveBeenCalledWith(expectedPath);

    // Emit progress update
    item.setReceivedBytes(1000);
    item.emit('updated', {}, 'progressing');
    expect(webContents.send).toHaveBeenCalledWith(
      NATIVE_DOWNLOADS_CHANNELS.progress,
      expect.objectContaining({
        fileName: 'quarterly.pdf',
        filePath: expectedPath,
        receivedBytes: 1000,
        totalBytes: 2000,
        progress: 0.5,
        status: 'downloading'
      })
    );

    // Simulate file existing on disk before completion & emit done
    await writeFile(expectedPath, 'pdf-bytes');
    item.setReceivedBytes(2000);
    item.emit('done', {}, 'completed');

    expect(webContents.send).toHaveBeenCalledWith(
      NATIVE_DOWNLOADS_CHANNELS.completed,
      expect.objectContaining({
        fileName: 'quarterly.pdf',
        filePath: expectedPath,
        size: 2000,
        progress: 1,
        status: 'completed'
      })
    );

    const history = await ipcMain.invoke(NATIVE_DOWNLOADS_CHANNELS.getHistory);
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      fileName: 'quarterly.pdf',
      filePath: expectedPath,
      status: 'completed'
    });

    // Collision avoidance on existing file
    expect(sanitizeFileName('..\\..\\weird:name.txt')).toBe('weird_name.txt');
    expect(resolveUniqueDownloadPath(defaultDownloadsDir, 'quarterly.pdf')).toBe(
      path.join(defaultDownloadsDir, 'quarterly (1).pdf')
    );

    manager.destroy();
  });
});
