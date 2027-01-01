/**
 * Spec-shaped `window.electronHelpers` host fake for Playwright browser scenarios
 * covering Electron window controls, chat/media popouts, and native file saving.
 */
export function installElectronHostFake({platform = 'linux', isCustomWindow = platform !== 'darwin'} = {}) {
  const log = {
    windowActions: [],
    popouts: [],
    savedFiles: [],
    openedFiles: [],
    externalUrls: [],
    contentProtection: []
  };

  const toByteLength = (data) => {
    if(!data) return 0;
    if(typeof data.byteLength === 'number') return data.byteLength;
    if(typeof data.length === 'number') return data.length;
    return 0;
  };

  const saveRecord = (kind, options = {}) => {
    const fileName = options.fileName || options.displayName || 'download';
    const record = {
      kind,
      fileName,
      displayName: options.displayName || fileName,
      mimeType: options.mimeType || '',
      bytesLength: toByteLength(options.data),
      filePath: `/tmp/ugram-downloads/${fileName}`
    };
    log.savedFiles.push(record);
    return Promise.resolve({ok: true, canceled: false, cancelled: false, filePath: record.filePath});
  };

  window.__electronHostLog = log;
  window.electronHelpers = {
    openExternal(url) {
      log.externalUrls.push(String(url));
    },
    setContentProtection(enabled) {
      log.contentProtection.push(Boolean(enabled));
    },
    windowControls: {
      platform,
      isCustomWindow: Boolean(isCustomWindow),
      close() {
        log.windowActions.push('close');
      },
      minimize() {
        log.windowActions.push('minimize');
      },
      toggleMaximize() {
        log.windowActions.push('toggleMaximize');
      }
    },
    popout: {
      async openChatPopout(payload) {
        const entry = {kind: 'chat', ...payload};
        log.popouts.push(entry);
        return {ok: true, key: `chat:${payload.peerId}:${payload.threadId || 0}`, reused: false};
      },
      async openMediaPopout(payload) {
        const entry = {kind: 'media', ...payload};
        log.popouts.push(entry);
        return {ok: true, key: `media:${payload.peerId}:${payload.mid}`, reused: false};
      },
      async closeAll() {
        log.popouts.length = 0;
        return {ok: true};
      },
      async list() {
        return log.popouts.slice();
      }
    },
    downloads: {
      async getDownloadsDir() {
        return '/tmp/ugram-downloads';
      },
      async openFile(filePath) {
        log.openedFiles.push({action: 'openFile', filePath});
        return {ok: true};
      },
      async showInFolder(filePath) {
        log.openedFiles.push({action: 'showInFolder', filePath});
        return {ok: true};
      },
      saveFileAs(options) {
        return saveRecord('saveFileAs', options);
      },
      saveToDownloads(options) {
        return saveRecord('saveToDownloads', options);
      }
    }
  };
}
