import {ObjectURLScope} from '@helpers/objectUrl';
import appDownloadManager from '@lib/appDownloadManager';
import {createZipArchive} from '@lib/export/exportArchive';
import {
  fetchExportContacts,
  serializeContactsToHtml
} from '@lib/export/exportContacts';
import {
  buildMediaRelativePath,
  clampMediaMaxSizeMb,
  DEFAULT_MEDIA_MAX_SIZE_MB,
  downloadMediaForExport,
  extractMediaDescriptor,
  MB,
  MEDIA_MAX_SIZE_PRESETS_MB,
  TDESKTOP_MEDIA_TYPE_MAP
} from '@lib/export/exportMedia';
import {escapeHtml} from '@lib/export/exportWriters';

export {
  clampMediaMaxSizeMb,
  DEFAULT_MEDIA_MAX_SIZE_MB,
  MEDIA_MAX_SIZE_PRESETS_MB,
  serializeContactsToHtml
};

export const EXPORT_SCOPES = ['chat', 'topic', 'account'];
export const EXPORT_FORMATS = ['json', 'html'];

export const DEFAULT_MEDIA_OPTIONS = {
  photos: true,
  videos: false,
  voiceMessages: false,
  videoMessages: false,
  stickers: false,
  gifs: false,
  files: false
};

export const DEFAULT_ACCOUNT_SECTIONS = {
  contacts: true,
  personalChats: true,
  groups: true,
  channels: true
};

export function createExportDataState(options = {}) {
  const defaultScope = options.scope || (options.peerId ? (options.threadId ? 'topic' : 'chat') : 'account');
  return {
    scope: EXPORT_SCOPES.includes(defaultScope) ? defaultScope : 'account',
    peerId: options.peerId,
    peerTitle: options.peerTitle || '',
    threadId: options.threadId,
    topicTitle: options.topicTitle || '',
    format: EXPORT_FORMATS.includes(options.format) ? options.format : 'json',
    fromDate: options.fromDate || '',
    toDate: options.toDate || '',
    includeMediaFiles: Boolean(options.includeMediaFiles),
    mediaMaxSizeMb: clampMediaMaxSizeMb(options.mediaMaxSizeMb ?? DEFAULT_MEDIA_MAX_SIZE_MB),
    media: {
      ...DEFAULT_MEDIA_OPTIONS,
      ...(options.media || {})
    },
    accountSections: {
      ...DEFAULT_ACCOUNT_SECTIONS,
      ...(options.accountSections || {})
    },
    status: 'idle',
    progress: {
      current: 0,
      total: 0,
      percent: 0,
      phase: ''
    },
    exportedMessagesCount: 0,
    exportedChatsCount: 0,
    exportedContactsCount: 0,
    exportedMediaCount: 0,
    skippedMediaCount: 0,
    failedMediaCount: 0,
    fileName: '',
    error: undefined
  };
}

export function parseDateInputToUnix(value, endOfDay = false) {
  if(!value || typeof value !== 'string') return 0;
  const trimmed = value.trim();
  if(!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return 0;
  const suffix = endOfDay ? 'T23:59:59.999Z' : 'T00:00:00.000Z';
  const ms = Date.parse(`${trimmed}${suffix}`);
  if(!Number.isFinite(ms) || ms <= 0) return 0;
  return Math.floor(ms / 1000);
}

export function filterMessagesByDateRange(messages, fromUnix = 0, toUnix = 0) {
  if(!Array.isArray(messages)) return [];
  return messages.filter((message) => {
    const date = Number(message?.date || 0);
    if(fromUnix && date && date < fromUnix) return false;
    if(toUnix && date && date > toUnix) return false;
    return true;
  });
}

export function filterMessagesByThread(messages, threadId) {
  if(!Array.isArray(messages)) return [];
  if(!threadId) return messages;
  const normalizedThreadId = Number(threadId);
  return messages.filter((message) => {
    if(!message) return false;
    if(Number(message.id) === normalizedThreadId) return true;
    const replyTo = message.reply_to;
    if(!replyTo) return false;
    if(Number(replyTo.reply_to_top_id) === normalizedThreadId) return true;
    if(replyTo.pFlags?.forum_topic && Number(replyTo.reply_to_msg_id) === normalizedThreadId) return true;
    return false;
  });
}

export function extractMediaMetadata(message, mediaOptions = DEFAULT_MEDIA_OPTIONS) {
  const descriptor = extractMediaDescriptor(message, mediaOptions);
  if(!descriptor) return undefined;
  if(descriptor.type === 'photo') {
    return {
      type: 'photo',
      id: descriptor.id
    };
  }
  return {
    type: descriptor.type,
    id: descriptor.id,
    fileName: descriptor.fileName,
    mimeType: descriptor.mimeType,
    size: descriptor.size,
    duration: descriptor.duration
  };
}

export function normalizeExportMessage(message, mediaOptions = DEFAULT_MEDIA_OPTIONS) {
  const date = Number(message?.date || 0);
  const fromId = message?.from_id?.user_id || message?.from_id?.channel_id || message?.from_id?.chat_id || message?.fromId;
  const media = extractMediaMetadata(message, mediaOptions);
  const entry = {
    id: message?.id,
    date,
    dateIso: date ? new Date(date * 1000).toISOString() : '',
    fromId: fromId !== undefined ? String(fromId) : undefined,
    text: typeof message?.message === 'string' ? message.message : ''
  };
  if(media) entry.media = media;
  return entry;
}

export function serializeExportToJson(payload) {
  return JSON.stringify(payload, null, 2);
}

function renderMessageMediaHtml(msg) {
  const filePath = msg.photo || msg.file || msg.media?.file;
  const mediaType = msg.media?.type;
  const label = msg.media?.fileName || filePath || mediaType || 'attachment';

  if(filePath) {
    const escapedPath = escapeHtml(filePath);
    if(msg.photo || mediaType === 'photo') {
      return `<div class="msg-media"><a href="${escapedPath}"><img class="msg-photo" src="${escapedPath}" alt="Photo"></a></div>`;
    }
    if(mediaType === 'voiceMessages' || msg.media_type === 'voice_message') {
      return `<div class="msg-media"><audio class="msg-audio" controls src="${escapedPath}"></audio><div class="msg-file-link"><a href="${escapedPath}">${escapeHtml(label)}</a></div></div>`;
    }
    if(
      mediaType === 'videos' ||
      mediaType === 'videoMessages' ||
      mediaType === 'gifs' ||
      msg.media_type === 'video_file' ||
      msg.media_type === 'video_message' ||
      msg.media_type === 'animation'
    ) {
      return `<div class="msg-media"><video class="msg-video" controls src="${escapedPath}"></video><div class="msg-file-link"><a href="${escapedPath}">${escapeHtml(label)}</a></div></div>`;
    }
    if((mediaType === 'stickers' || msg.media_type === 'sticker') && /\.(webp|png|jpe?g|gif)$/i.test(filePath)) {
      return `<div class="msg-media"><img class="msg-sticker" src="${escapedPath}" alt="Sticker"></div>`;
    }
    return `<div class="msg-media"><a class="msg-file-link" href="${escapedPath}">${escapeHtml(label)}</a></div>`;
  }

  if(!msg.media) return '';
  const statusNote = msg.media.skippedReason === 'oversized' ?
    ' (skipped: exceeds size limit)' :
    msg.media.error ?
      ' (download failed)' :
      '';
  return `<div class="msg-media">[${escapeHtml(msg.media.type)}${msg.media.fileName ? `: ${escapeHtml(msg.media.fileName)}` : ''}${statusNote}]</div>`;
}

export function serializeExportToHtml(payload) {
  const topicTitle = payload.topicTitle || payload.chats?.[0]?.topicTitle;
  const title = payload.scope === 'topic' ?
    `Telegram Topic Export${topicTitle ? ` — ${topicTitle}` : ''}` :
    payload.scope === 'chat' ?
      `Telegram Chat Export${payload.chats?.[0]?.title ? ` — ${payload.chats[0].title}` : ''}` :
      'Telegram Account Data Export';

  const contactsSection = payload.contacts && Array.isArray(payload.contacts.list) ?
    `<section class="contacts-index"><h2>Contacts</h2><p><a class="contacts-link" href="lists/contacts.html">Contacts (${payload.contacts.list.length})</a></p></section>` :
    '';

  const sections = (payload.chats || []).map((chat) => {
    const heading = escapeHtml(chat.title || `Chat ${chat.peerId ?? ''}`);
    const topicBadge = chat.threadId ? `<span class="meta-badge">Topic #${escapeHtml(chat.threadId)}</span>` : '';
    const rows = (chat.messages || []).map((msg) => {
      const mediaHtml = renderMessageMediaHtml(msg);
      const sender = msg.fromId ? `<span class="msg-sender">${escapeHtml(msg.fromId)}</span>` : '';
      const textHtml = msg.text ? `<div class="msg-text">${escapeHtml(msg.text)}</div>` : '';
      return `<article class="msg"><header class="msg-head">${sender}<time class="msg-date">${escapeHtml(msg.dateIso)}</time></header>${textHtml}${mediaHtml}</article>`;
    }).join('\n');
    return `<section class="chat-section"><h2>${heading} ${topicBadge}</h2><p class="chat-count">${chat.messageCount} messages</p><div class="messages">${rows}</div></section>`;
  }).join('\n');

  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(title)}</title>`,
    '<style>',
    ':root { --bg: Canvas; --fg: CanvasText; --muted: GrayText; --border: ButtonBorder; --card: Field; }',
    'body { margin: 0; padding: 24px; background: var(--bg); color: var(--fg); line-height: 1.5; }',
    '.export-wrap { max-width: 820px; margin: 0 auto; }',
    '.export-header { border-bottom: 1px solid var(--border); padding-bottom: 12px; margin-bottom: 20px; }',
    '.export-meta { color: var(--muted); font-size: 0.875rem; margin: 4px 0 0; }',
    '.contacts-index { padding: 12px 14px; border: 1px solid var(--border); border-radius: 8px; background: var(--card); margin-bottom: 20px; }',
    '.contacts-index h2 { margin: 0 0 6px; font-size: 1.1rem; }',
    '.contacts-index p { margin: 0; }',
    '.chat-section { margin-bottom: 28px; }',
    '.chat-count { color: var(--muted); font-size: 0.85rem; margin: 0 0 12px; }',
    '.meta-badge { font-size: 0.8rem; color: var(--muted); font-weight: normal; }',
    '.msg { padding: 10px 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--card); margin-bottom: 8px; }',
    '.msg-head { display: flex; justify-content: space-between; gap: 8px; font-size: 0.8rem; color: var(--muted); margin-bottom: 4px; }',
    '.msg-text { white-space: pre-wrap; word-break: break-word; }',
    '.msg-media { margin-top: 6px; font-size: 0.85rem; color: var(--muted); }',
    '.msg-photo, .msg-video { max-width: 100%; max-height: 420px; border-radius: 6px; display: block; }',
    '.msg-sticker { max-width: 180px; max-height: 180px; display: block; }',
    '.msg-audio { max-width: 100%; display: block; }',
    '.msg-file-link { margin-top: 4px; font-size: 0.8rem; }',
    '</style>',
    '</head>',
    '<body>',
    '<main class="export-wrap">',
    `<header class="export-header"><h1>${escapeHtml(title)}</h1><p class="export-meta">Exported at ${escapeHtml(payload.exportedAt)} &middot; Scope: ${escapeHtml(payload.scope)}</p></header>`,
    contactsSection,
    sections,
    '</main>',
    '</body>',
    '</html>'
  ].join('\n');
}

export function buildExportFileName(state, now = new Date()) {
  const stamp = now.toISOString().slice(0, 10);
  const ext = state.archive || state.includeMediaFiles ?
    'zip' :
    (state.format === 'html' ? 'html' : 'json');
  if(state.scope === 'topic' && state.peerId && state.threadId) {
    return `telegram-topic-${state.peerId}-${state.threadId}-${stamp}.${ext}`;
  }
  if(state.scope === 'chat' && state.peerId) {
    return `telegram-chat-${state.peerId}-${stamp}.${ext}`;
  }
  return `telegram-export-${stamp}.${ext}`;
}

export function triggerBrowserDownload({
  content,
  mimeType,
  fileName,
  objectUrlScope,
  createAnchor
}) {
  const scope = objectUrlScope || new ObjectURLScope();
  const blob = new Blob([content], {type: mimeType});
  const url = scope.create(blob);
  const anchor = createAnchor ? createAnchor() : document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  if(typeof document !== 'undefined' && document.body && !createAnchor) {
    anchor.style.display = 'none';
    document.body.append(anchor);
  }
  anchor.click();
  if(typeof anchor.remove === 'function') {
    anchor.remove();
  }
  if(typeof setTimeout === 'function') {
    setTimeout(() => {
      scope.release(url);
    }, 1000);
  }
  return url;
}

function errorMessage(error) {
  if(error instanceof Error && error.message) return error.message;
  return String(error || 'Export failed');
}

function resolveDownloadManager(options, managers) {
  if(options.downloadManager) return options.downloadManager;
  if(managers?.appDownloadManager) return managers.appDownloadManager;
  if(typeof managers?.apiFileManager?.downloadMedia === 'function') {
    return {
      downloadMedia: (downloadOptions) => managers.apiFileManager.downloadMedia(downloadOptions)
    };
  }
  return appDownloadManager;
}

async function resolveAccountPeerTargets(managers, state, explicitPeerIds) {
  if(Array.isArray(explicitPeerIds) && explicitPeerIds.length) {
    return explicitPeerIds.map((peerId) => ({peerId, title: String(peerId)}));
  }
  const dialogsGetter = managers?.appMessagesManager?.getDialogs || managers?.dialogsStorage?.getDialogs;
  if(typeof dialogsGetter === 'function') {
    try {
      const result = await dialogsGetter.call(managers.appMessagesManager || managers.dialogsStorage, {limit: 100});
      const dialogs = Array.isArray(result) ? result : (result?.dialogs || []);
      const targets = [];
      for(const dialog of dialogs) {
        const peerId = dialog?.peerId ?? dialog?.peer?.user_id ?? dialog?.peer?.chat_id ?? dialog?.peer?.channel_id;
        if(peerId === undefined || peerId === null) continue;
        targets.push({peerId, title: dialog?.title || String(peerId)});
      }
      if(targets.length) return targets;
    } catch{
      // Fall back to peerId if provided.
    }
  }
  if(state.peerId) {
    return [{peerId: state.peerId, title: state.peerTitle || String(state.peerId)}];
  }
  return [];
}

export function createExportDataController(options) {
  const {
    state,
    managers,
    peerIds,
    pageLimit = 100,
    maxPagesPerPeer = 200,
    now = () => new Date(),
    onStateChange
  } = options;
  const objectUrlScope = options.objectUrlScope || new ObjectURLScope();
  const downloadImpl = options.triggerDownload || triggerBrowserDownload;
  const downloadManager = resolveDownloadManager(options, managers);
  let cancelled = false;
  let disposed = false;
  let takeoutActive = false;
  let finishPromise;

  function notify() {
    onStateChange?.(state);
  }

  function setProgress(current, total, phase) {
    const safeTotal = Math.max(total || 0, current || 0);
    const percent = safeTotal > 0 ? Math.min(100, Math.round((current / safeTotal) * 100)) : 0;
    state.progress = {
      current,
      total: safeTotal,
      percent,
      phase
    };
    notify();
  }

  async function finishTakeout(success) {
    if(!takeoutActive) return;
    takeoutActive = false;
    const exportManager = managers?.appExportManager;
    if(!exportManager?.finishTakeoutSession) return;
    if(finishPromise) {
      await finishPromise;
      return;
    }
    finishPromise = Promise.resolve(exportManager.finishTakeoutSession(success)).catch(() => undefined).finally(() => {
      finishPromise = undefined;
    });
    await finishPromise;
  }

  function setScope(scope) {
    if(state.status === 'running' || !EXPORT_SCOPES.includes(scope)) return;
    state.scope = scope;
    notify();
  }

  function setFormat(format) {
    if(state.status === 'running' || !EXPORT_FORMATS.includes(format)) return;
    state.format = format;
    notify();
  }

  function setDateRange({fromDate, toDate}) {
    if(state.status === 'running') return;
    if(fromDate !== undefined) state.fromDate = fromDate;
    if(toDate !== undefined) state.toDate = toDate;
    notify();
  }

  function setIncludeMediaFiles(enabled) {
    if(state.status === 'running') return;
    state.includeMediaFiles = Boolean(enabled);
    notify();
  }

  function setMediaMaxSizeMb(sizeMb) {
    if(state.status === 'running') return;
    state.mediaMaxSizeMb = clampMediaMaxSizeMb(sizeMb);
    notify();
  }

  function toggleMediaOption(key, enabled) {
    if(state.status === 'running' || !(key in state.media)) return;
    state.media[key] = Boolean(enabled);
    notify();
  }

  function toggleAccountSection(key, enabled) {
    if(state.status === 'running' || !(key in state.accountSections)) return;
    state.accountSections[key] = Boolean(enabled);
    notify();
  }

  async function fetchPeerMessages(peerId, fromUnix, toUnix, onPageFetched) {
    const exportManager = managers.appExportManager;
    const collected = [];
    const seen = new Set();
    let offsetId = 0;

    for(let page = 0; page < maxPagesPerPeer; ++page) {
      if(cancelled || disposed) break;
      const result = await exportManager.getTakeoutHistory({
        peerId,
        limit: pageLimit,
        offsetId,
        offsetDate: page === 0 && toUnix ? toUnix : 0
      });
      if(cancelled || disposed) break;

      const messages = Array.isArray(result?.messages) ? result.messages : [];
      let reachedBeforeFrom = false;
      for(const message of messages) {
        if(!message || seen.has(message.id)) continue;
        seen.add(message.id);
        const date = Number(message.date || 0);
        if(fromUnix && date && date < fromUnix) {
          reachedBeforeFrom = true;
          continue;
        }
        collected.push(message);
      }

      onPageFetched?.(collected.length, page + 1);

      if(reachedBeforeFrom || messages.length < pageLimit) break;
      const nextOffsetId = messages.reduce((min, msg) => Math.min(min, msg.id), Number.MAX_SAFE_INTEGER);
      if(!Number.isSafeInteger(nextOffsetId) || nextOffsetId <= 0 || (offsetId && nextOffsetId >= offsetId)) break;
      offsetId = nextOffsetId;
    }

    return collected;
  }

  async function startExport() {
    if(disposed || state.status === 'running') return false;
    const exportManager = managers?.appExportManager;
    if(!exportManager?.initTakeoutSession || !exportManager?.getTakeoutHistory) {
      state.status = 'error';
      state.error = 'Export manager is unavailable';
      notify();
      return false;
    }

    const fromUnix = parseDateInputToUnix(state.fromDate, false);
    const toUnix = parseDateInputToUnix(state.toDate, true);
    if(fromUnix && toUnix && fromUnix > toUnix) {
      state.status = 'error';
      state.error = 'Start date must be before end date';
      notify();
      return false;
    }

    const includeMediaFiles = Boolean(state.includeMediaFiles);
    const mediaMaxSizeMb = clampMediaMaxSizeMb(state.mediaMaxSizeMb);
    const mediaMaxSizeBytes = mediaMaxSizeMb * MB;

    cancelled = false;
    state.status = 'running';
    state.error = undefined;
    state.exportedMessagesCount = 0;
    state.exportedChatsCount = 0;
    state.exportedContactsCount = 0;
    state.exportedMediaCount = 0;
    state.skippedMediaCount = 0;
    state.failedMediaCount = 0;
    state.fileName = '';
    setProgress(0, 100, 'initializing');

    let succeeded = false;
    try {
      const takeoutParams = state.scope === 'account' ? {
        contacts: state.accountSections.contacts,
        files: includeMediaFiles,
        ...(includeMediaFiles ? {fileMaxSize: mediaMaxSizeBytes} : {}),
        messageUsers: state.accountSections.personalChats,
        messageChats: state.accountSections.groups,
        messageMegagroups: state.accountSections.groups,
        messageChannels: state.accountSections.channels
      } : {
        contacts: false,
        files: includeMediaFiles,
        ...(includeMediaFiles ? {fileMaxSize: mediaMaxSizeBytes} : {}),
        messageUsers: true,
        messageChats: true,
        messageMegagroups: true,
        messageChannels: true
      };

      await exportManager.initTakeoutSession(takeoutParams);
      takeoutActive = true;
      if(cancelled || disposed) return false;

      if(typeof exportManager.getSplitRanges === 'function') {
        await exportManager.getSplitRanges().catch(() => []);
      }
      if(cancelled || disposed) return false;

      const exportDate = now();
      let contactsPayload;
      if(state.scope === 'account' && state.accountSections.contacts) {
        setProgress(5, 100, 'contacts');
        contactsPayload = await fetchExportContacts(managers, {exportDate});
        if(cancelled || disposed) return false;
        state.exportedContactsCount = contactsPayload.list.length;
        notify();
      }

      const targets = state.scope === 'account' ?
        await resolveAccountPeerTargets(managers, state, peerIds) :
        [{peerId: state.peerId, title: state.peerTitle || String(state.peerId || '')}];

      const exportedChats = [];
      const mediaTasks = [];
      let totalMessages = 0;
      const totalTargets = Math.max(targets.length, 1);
      const fetchMaxPercent = includeMediaFiles ? 60 : 90;

      for(let index = 0; index < targets.length; ++index) {
        if(cancelled || disposed) return false;
        const target = targets[index];
        if(target.peerId === undefined || target.peerId === null) continue;

        setProgress(Math.round((index / totalTargets) * fetchMaxPercent), 100, 'fetching');
        const rawMessages = await fetchPeerMessages(target.peerId, fromUnix, toUnix, (count) => {
          state.exportedMessagesCount = totalMessages + count;
          const fractional = Math.min(0.9, count / Math.max(count + pageLimit, 1));
          setProgress(Math.round(((index + fractional) / totalTargets) * fetchMaxPercent), 100, 'fetching');
        });
        if(cancelled || disposed) return false;

        let filtered = filterMessagesByDateRange(rawMessages, fromUnix, toUnix);
        if(state.scope === 'topic' && state.threadId) {
          filtered = filterMessagesByThread(filtered, state.threadId);
        }

        const sorted = filtered.sort((a, b) => (a.date || 0) - (b.date || 0) || (a.id || 0) - (b.id || 0));
        const normalizedMessages = sorted.map((message) => {
          const entry = normalizeExportMessage(message, state.media);
          if(includeMediaFiles) {
            const descriptor = extractMediaDescriptor(message, state.media);
            if(descriptor) {
              mediaTasks.push({entry, descriptor});
            }
          }
          return entry;
        });

        totalMessages += normalizedMessages.length;
        state.exportedMessagesCount = totalMessages;
        state.exportedChatsCount = exportedChats.length + 1;

        exportedChats.push({
          peerId: target.peerId,
          title: target.title || String(target.peerId),
          threadId: state.scope === 'topic' ? state.threadId : undefined,
          topicTitle: state.scope === 'topic' ? state.topicTitle : undefined,
          messageCount: normalizedMessages.length,
          messages: normalizedMessages
        });
      }

      if(cancelled || disposed) return false;

      const archiveEntries = {};
      if(includeMediaFiles && mediaTasks.length) {
        const usedPaths = new Set();
        const totalMedia = mediaTasks.length;

        for(let i = 0; i < totalMedia; ++i) {
          if(cancelled || disposed) return false;
          const {entry, descriptor} = mediaTasks[i];
          const percent = 60 + Math.round((i / totalMedia) * 32);
          setProgress(percent, 100, 'downloading_media');

          const result = await downloadMediaForExport({
            descriptor,
            maxSizeBytes: mediaMaxSizeBytes,
            downloadManager,
            isCancelled: () => cancelled || disposed
          });
          if(result.status === 'cancelled' || cancelled || disposed) return false;

          if(result.status === 'downloaded') {
            const relativePath = buildMediaRelativePath(descriptor, usedPaths);
            archiveEntries[relativePath] = result.bytes;
            if(descriptor.type === 'photo') {
              entry.photo = relativePath;
            } else {
              entry.file = relativePath;
              if(TDESKTOP_MEDIA_TYPE_MAP[descriptor.type]) {
                entry.media_type = TDESKTOP_MEDIA_TYPE_MAP[descriptor.type];
              }
            }
            if(entry.media) {
              entry.media.file = relativePath;
            }
            state.exportedMediaCount += 1;
          } else if(result.status === 'skipped') {
            if(entry.media) {
              entry.media.skippedReason = result.reason;
            }
            state.skippedMediaCount += 1;
          } else {
            if(entry.media) {
              entry.media.error = result.reason;
            }
            state.failedMediaCount += 1;
          }

          const afterPercent = 60 + Math.round(((i + 1) / totalMedia) * 32);
          setProgress(afterPercent, 100, 'downloading_media');
        }
      }

      if(cancelled || disposed) return false;

      setProgress(95, 100, 'serializing');
      const payload = {
        exportedAt: exportDate.toISOString(),
        scope: state.scope,
        format: state.format,
        dateRange: {
          fromDate: state.fromDate || undefined,
          toDate: state.toDate || undefined
        },
        mediaOptions: {...state.media},
        ...(includeMediaFiles ? {
          includeMediaFiles: true,
          mediaMaxSizeMb,
          mediaStats: {
            downloaded: state.exportedMediaCount,
            skipped: state.skippedMediaCount,
            failed: state.failedMediaCount
          }
        } : {}),
        ...(contactsPayload ? {contacts: contactsPayload} : {}),
        chats: exportedChats
      };

      const isHtml = state.format === 'html';
      const hasContactsHtml = isHtml && Boolean(contactsPayload);
      const shouldZip = includeMediaFiles || hasContactsHtml;
      const fileName = buildExportFileName({...state, archive: shouldZip}, exportDate);

      if(shouldZip) {
        if(isHtml) {
          archiveEntries['export_results.html'] = serializeExportToHtml(payload);
          if(contactsPayload) {
            archiveEntries['lists/contacts.html'] = serializeContactsToHtml(contactsPayload, {
              backHref: '../export_results.html',
              exportedAt: payload.exportedAt
            });
          }
        } else {
          archiveEntries['result.json'] = serializeExportToJson(payload);
        }

        const zipBytes = createZipArchive(archiveEntries);
        downloadImpl({
          content: zipBytes,
          mimeType: 'application/zip',
          fileName,
          objectUrlScope
        });
      } else {
        const content = isHtml ? serializeExportToHtml(payload) : serializeExportToJson(payload);
        const mimeType = isHtml ? 'text/html;charset=utf-8' : 'application/json;charset=utf-8';
        downloadImpl({
          content,
          mimeType,
          fileName,
          objectUrlScope
        });
      }

      state.fileName = fileName;
      state.exportedMessagesCount = totalMessages;
      state.exportedChatsCount = exportedChats.length;
      state.status = 'completed';
      setProgress(100, 100, 'completed');
      succeeded = true;
      return true;
    } catch(error) {
      if(!cancelled && !disposed) {
        state.status = 'error';
        state.error = errorMessage(error);
        notify();
      }
      return false;
    } finally {
      await finishTakeout(succeeded && !cancelled && !disposed);
    }
  }

  async function cancelExport() {
    if(cancelled) return;
    cancelled = true;
    if(state.status === 'running') {
      state.status = 'cancelled';
      state.progress = {
        ...state.progress,
        phase: 'cancelled'
      };
      notify();
    }
    await finishTakeout(false);
  }

  function dispose() {
    if(disposed) return;
    disposed = true;
    cancelled = true;
    void finishTakeout(false);
    objectUrlScope.dispose();
  }

  return {
    cancelExport,
    dispose,
    setDateRange,
    setFormat,
    setIncludeMediaFiles,
    setMediaMaxSizeMb,
    setScope,
    startExport,
    toggleAccountSection,
    toggleMediaOption
  };
}
