const {randomUUID} = require('node:crypto');
const path = require('node:path');
const {
  BRIDGE_CHANNELS,
  formatShareText,
  isExternalMode,
  isWindowUsable,
  parseHttpUrl,
  VALID_SHARE_TARGETS
} = require('./multimodalConstants');

const MAX_HISTORY_ITEMS = 50;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const formatClipboardText = formatShareText;

const MIME_EXTENSIONS = {
  'image/png':  'png',
  'image/jpeg': 'jpg',
  'image/jpg':  'jpg',
  'image/webp': 'webp',
  'image/gif':  'gif',
  'image/avif': 'avif'
};

function sanitizeFiles(files) {
  if(!Array.isArray(files)) {
    return [];
  }

  const normalized = [];
  for(const file of files) {
    if(!file || typeof file !== 'object' || typeof file.dataUrl !== 'string' || !file.dataUrl.startsWith('data:')) {
      continue;
    }

    normalized.push({
      name:    typeof file.name === 'string' && file.name.trim() ? file.name.trim() : `attachment-${normalized.length + 1}`,
      mime:    typeof file.mime === 'string' && file.mime.trim() ? file.mime.trim() : 'application/octet-stream',
      dataUrl: file.dataUrl
    });
  }

  return normalized;
}

function inferKind({kind, text, url, files, srcURL}) {
  if(typeof kind === 'string' && kind.trim()) {
    return kind.trim();
  }

  if((Array.isArray(files) && files.length > 0) || srcURL) {
    return 'media';
  }

  if(url && !text) {
    return 'link';
  }

  return text ? 'text' : 'link';
}

function normalizeShareInput(input) {
  if(!input || typeof input !== 'object') {
    throw new Error('Share payload must be an object');
  }

  const target = typeof input.target === 'string' && VALID_SHARE_TARGETS.has(input.target)
    ? input.target
    : 'telegram';
  const source = typeof input.source === 'string' && input.source.trim()
    ? input.source.trim()
    : 'external';
  const text = typeof input.text === 'string' ? input.text.trim() : '';
  const url = typeof input.url === 'string' ? input.url.trim() : '';
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  const author = typeof input.author === 'string' ? input.author.trim() : '';
  const files = sanitizeFiles(input.files);
  const sourceAccountId = typeof input.sourceAccountId === 'string' && input.sourceAccountId.trim()
    ? input.sourceAccountId.trim()
    : undefined;
  const targetAccountId = typeof input.targetAccountId === 'string' && input.targetAccountId.trim()
    ? input.targetAccountId.trim()
    : undefined;

  return {
    id:        typeof input.id === 'string' && input.id ? input.id : randomUUID(),
    source,
    ...(sourceAccountId ? {sourceAccountId} : {}),
    target,
    ...(targetAccountId ? {targetAccountId} : {}),
    kind:      inferKind({kind: input.kind, text, url, files, srcURL: input.srcURL}),
    text,
    url,
    title,
    author,
    files,
    createdAt: Date.now(),
    status:    'queued'
  };
}

async function fetchImageAsFile(srcURL, fetchImpl) {
  if(typeof fetchImpl !== 'function') {
    return null;
  }

  const parsed = parseHttpUrl(srcURL);
  if(!parsed) {
    return null;
  }

  const response = await fetchImpl(parsed.toString());
  if(!response || !response.ok) {
    return null;
  }

  const contentLengthHeader = response.headers?.get?.('content-length');
  const declaredLength = contentLengthHeader ? Number.parseInt(contentLengthHeader, 10) : 0;
  if(Number.isFinite(declaredLength) && declaredLength > MAX_IMAGE_BYTES) {
    return null;
  }

  const arrayBuffer = await response.arrayBuffer();
  if(!arrayBuffer || arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
    return null;
  }

  const rawContentType = response.headers?.get?.('content-type') || 'application/octet-stream';
  const mime = rawContentType.split(';')[0].trim().toLowerCase() || 'application/octet-stream';
  const baseName = path.basename(parsed.pathname || '') || `image.${MIME_EXTENSIONS[mime] || 'bin'}`;
  const hasExt = baseName.includes('.');
  const name = hasExt ? baseName : `${baseName}.${MIME_EXTENSIONS[mime] || 'bin'}`;
  const dataUrl = `data:${mime};base64,${Buffer.from(arrayBuffer).toString('base64')}`;

  return {name, mime, dataUrl};
}

function createShareBridge({
  mainWindow,
  multimodal,
  ipcMain,
  clipboard,
  nativeImage,
  fetchImpl
}) {
  const history = [];
  const registeredHandlers = [];

  function getHistory(options = {}) {
    const rawLimit = typeof options === 'number' ? options : options?.limit;
    const limit = Math.max(1, Math.min(MAX_HISTORY_ITEMS, Number(rawLimit) || MAX_HISTORY_ITEMS));
    return history.slice(0, limit);
  }

  function emitUpdated(latest = null) {
    if(!isWindowUsable(mainWindow)) {
      return;
    }

    mainWindow.webContents?.send?.(BRIDGE_CHANNELS.updated, {
      history: getHistory(),
      latest
    });
  }

  function writeClipboardFallback(item) {
    let copied = false;

    if(clipboard && typeof clipboard.writeText === 'function') {
      const text = formatClipboardText(item);
      if(text) {
        clipboard.writeText(text);
        copied = true;
      }
    }

    if(clipboard && typeof clipboard.writeImage === 'function' && nativeImage && item.files?.length) {
      const imageFile = item.files.find((file) => file.mime?.startsWith('image/'));
      if(imageFile) {
        try {
          const img = nativeImage.createFromDataURL(imageFile.dataUrl);
          if(img && !img.isEmpty?.()) {
            clipboard.writeImage(img);
            copied = true;
          }
        } catch(error) {}
      }
    }

    return copied;
  }

  async function deliver(itemOrId, options = {}) {
    const item = typeof itemOrId === 'string'
      ? history.find((entry) => entry.id === itemOrId)
      : itemOrId;

    if(!item) {
      throw new Error(`Share item not found: ${String(itemOrId)}`);
    }

    const target = typeof options?.target === 'string' && VALID_SHARE_TARGETS.has(options.target)
      ? options.target
      : item.target;
    item.target = target;

    const targetAccountId = typeof options?.targetAccountId === 'string' && options.targetAccountId.trim()
      ? options.targetAccountId.trim()
      : (typeof item.targetAccountId === 'string' && item.targetAccountId.trim() ? item.targetAccountId.trim() : undefined);
    if(targetAccountId) {
      item.targetAccountId = targetAccountId;
    }

    if(target === 'bridge') {
      item.status = 'saved';
      item.delivery = {delivered: true, method: 'saved', reason: null};
      emitUpdated(item);
      return {item, ...item.delivery};
    }

    if(target === 'telegram') {
      if(options?.switchTab !== false && multimodal?.switchMode) {
        await multimodal.switchMode('telegram');
      }

      if(isWindowUsable(mainWindow)) {
        mainWindow.webContents?.send?.(BRIDGE_CHANNELS.incoming, item);
      }

      item.status = 'delivered';
      item.delivery = {delivered: true, method: 'ipc-telegram', reason: null};
      emitUpdated(item);
      return {item, ...item.delivery};
    }

    if(isExternalMode(target)) {
      if(targetAccountId && multimodal?.switchAccount) {
        await multimodal.switchAccount(target, targetAccountId);
      }

      if(options?.switchTab !== false && multimodal?.switchMode) {
        await multimodal.switchMode(target);
      }

      let deliveryResult = {
        delivered: false,
        method:    'none',
        reason:    'Multimodal shell is not available'
      };

      if(multimodal?.deliverShareToView) {
        deliveryResult = targetAccountId
          ? await multimodal.deliverShareToView(target, item, {accountId: targetAccountId})
          : await multimodal.deliverShareToView(target, item);
      }

      let copiedToClipboard = false;
      if(!deliveryResult.delivered || options?.copyToClipboard) {
        copiedToClipboard = writeClipboardFallback(item);
      }

      item.status = deliveryResult.delivered
        ? 'delivered'
        : (copiedToClipboard ? 'clipboard' : 'failed');
      item.delivery = {
        ...deliveryResult,
        copiedToClipboard
      };
      emitUpdated(item);
      return {item, ...item.delivery};
    }

    throw new Error(`Unsupported share target: ${target}`);
  }

  async function share(input) {
    const item = normalizeShareInput(input);

    if(input?.srcURL && item.files.length === 0) {
      try {
        const fetched = await fetchImageAsFile(input.srcURL, fetchImpl);
        if(fetched) {
          item.files.push(fetched);
          item.kind = 'media';
        }
      } catch(error) {
        console.warn('Failed to fetch shared image URL:', error?.message || error);
      }
    }

    history.unshift(item);
    if(history.length > MAX_HISTORY_ITEMS) {
      history.length = MAX_HISTORY_ITEMS;
    }

    emitUpdated(item);

    return await deliver(item, {
      target:          item.target,
      ...(item.targetAccountId ? {targetAccountId: item.targetAccountId} : {}),
      switchTab:       input?.switchTab,
      copyToClipboard: input?.copyToClipboard
    });
  }

  function clearHistory() {
    history.length = 0;
    emitUpdated(null);
    return {cleared: true, count: 0};
  }

  function registerIpc() {
    if(!ipcMain) {
      return;
    }

    const bind = (channel, handler) => {
      ipcMain.handle(channel, handler);
      registeredHandlers.push(channel);
    };

    bind(BRIDGE_CHANNELS.share, (_event, payload) => share(payload));
    bind(BRIDGE_CHANNELS.getHistory, (_event, options) => getHistory(options));
    bind(BRIDGE_CHANNELS.clearHistory, () => clearHistory());
    bind(BRIDGE_CHANNELS.deliver, (_event, payload) => {
      if(typeof payload === 'string') {
        return deliver(payload);
      }
      return deliver(payload?.id ?? payload, payload);
    });
  }

  function destroy() {
    if(!ipcMain) {
      return;
    }

    for(const channel of registeredHandlers) {
      ipcMain.removeHandler?.(channel);
    }
    registeredHandlers.length = 0;
  }

  registerIpc();

  return {
    clearHistory,
    deliver,
    destroy,
    getHistory,
    share
  };
}

module.exports = {
  BRIDGE_CHANNELS,
  createShareBridge,
  fetchImageAsFile,
  formatClipboardText,
  MAX_HISTORY_ITEMS,
  MAX_IMAGE_BYTES,
  normalizeShareInput
};
