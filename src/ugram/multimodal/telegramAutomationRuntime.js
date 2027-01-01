import requireDelivery from '@helpers/requireDelivery';
import {getElectronAutomationApi} from '@/ugram/multimodal/constants';
import backend, {BACKEND_EVENTS} from '@backend';
import {ChatRight, EntityKind, MediaKind} from '@backend/model';

const RUNTIME_STATE_KEY = Symbol.for('ugram.telegramAutomationRuntime.state');
const MAX_RECENT_INCOMING = 200;

const defaultServices = Object.freeze({
  async getAppImManager() {
    return window.appImManager || (await import('@lib/appImManager')).default;
  },
  getAutomationApi() {
    return getElectronAutomationApi();
  }
});

const runtimeState = globalThis[RUNTIME_STATE_KEY] || (globalThis[RUNTIME_STATE_KEY] = {
  services: defaultServices,
  initialized: false,
  shouldWatchIncoming: false,
  cleanups: [],
  recentIncomingKeys: new Set()
});

export function setTelegramAutomationServices(overrides) {
  runtimeState.services = overrides ? Object.freeze({...defaultServices, ...overrides}) : defaultServices;
}

function getServices() {
  return runtimeState.services || defaultServices;
}

function extractPeerUsername(peer) {
  if(!peer || typeof peer !== 'object') {
    return '';
  }
  if(typeof peer.username === 'string' && peer.username.trim()) {
    return peer.username.trim();
  }
  if(Array.isArray(peer.usernames)) {
    const active = peer.usernames.find((u) => u?.active && typeof u.username === 'string' && u.username.trim());
    if(active) {
      return active.username.trim();
    }
    const first = peer.usernames.find((u) => typeof u?.username === 'string' && u.username.trim());
    if(first) {
      return first.username.trim();
    }
  }
  return '';
}

function classifyPeer(peer, peerId, myId) {
  if(myId != null && String(peerId) === String(myId)) {
    return 'saved';
  }
  if(!peer || typeof peer !== 'object') {
    return Number(peerId) < 0 ? 'group' : 'user';
  }
  if(backend.model.peer.isUser(peer)) {
    return backend.model.peer.isBot(peer) ? 'bot' : 'user';
  }
  if(backend.model.peer.isChannel(peer)) {
    return backend.model.peer.isMegagroup(peer) ? 'group' : 'channel';
  }
  if(backend.model.peer.isChat(peer)) {
    return 'group';
  }
  return Number(peerId) < 0 ? 'group' : 'user';
}

function formatPeerTitle(peer, peerId, kind) {
  if(kind === 'saved') {
    return 'Saved Messages';
  }
  if(!peer || typeof peer !== 'object') {
    return `Chat ${peerId}`;
  }
  if(typeof peer.title === 'string' && peer.title.trim()) {
    return peer.title.trim();
  }
  const fullName = [peer.first_name, peer.last_name]
    .filter((part) => typeof part === 'string' && part.trim())
    .map((part) => part.trim())
    .join(' ');
  if(fullName) {
    return fullName;
  }
  const username = extractPeerUsername(peer);
  if(username) {
    return `@${username}`;
  }
  return `Chat ${peerId}`;
}

export function canSendToPeer(peer, peerId, myId) {
  if(myId != null && String(peerId) === String(myId)) {
    return true;
  }
  if(!peer) {
    return true;
  }
  if(backend.model.peer.isForbidden(peer) || backend.model.peer.isEmpty(peer)) {
    return false;
  }
  if(
    backend.model.peer.isLeft(peer) ||
    backend.model.peer.isDeactivated(peer) ||
    backend.model.peer.isKicked(peer) ||
    backend.model.peer.isDeleted(peer)
  ) {
    return false;
  }
  if(backend.model.peer.isBroadcast(peer)) {
    return Boolean(backend.model.peer.isCreator(peer) || backend.model.peer.hasAdminRight(peer, ChatRight.POST_MESSAGES));
  }
  if(backend.model.peer.isAnyGroup(peer)) {
    if(backend.model.peer.isCreator(peer) || peer.admin_rights) {
      return true;
    }
    if(backend.model.peer.hasBannedRight(peer, ChatRight.SEND_MESSAGES) || backend.model.peer.hasDefaultBannedRight(peer, ChatRight.SEND_MESSAGES)) {
      return false;
    }
    return true;
  }
  return true;
}

export async function listCachedTelegramPeers() {
  const myId = backend.session.peekMyId();
  let dialogs = [];
  try {
    dialogs = await backend.dialogs.getCachedDialogs(false);
  } catch(err) {
    dialogs = [];
  }

  const seen = new Set();
  const peers = [];

  seen.add(String(myId));
  peers.push({
    peerId: myId,
    title: 'Saved Messages',
    kind: 'saved',
    username: '',
    canSend: true
  });

  if(Array.isArray(dialogs)) {
    for(const dialog of dialogs) {
      const peerId = dialog?.peerId;
      if(peerId == null) {
        continue;
      }
      const key = String(peerId);
      if(seen.has(key)) {
        continue;
      }
      seen.add(key);

      let peer = backend.peers.peekPeer(peerId);

      if(!peer) {
        try {
          peer = await backend.peers.getPeer(peerId);
        } catch(err) {
          peer = null;
        }
      }

      const kind = classifyPeer(peer, peerId, myId);
      const username = extractPeerUsername(peer);
      const title = formatPeerTitle(peer, peerId, kind);
      const canSend = canSendToPeer(peer, peerId, myId);

      peers.push({
        peerId,
        title,
        kind,
        username,
        canSend
      });
    }
  }

  return peers;
}

export async function executeTelegramSend({peerId, text}) {
  if(peerId === null || peerId === undefined || peerId === '') {
    throw new Error('Missing peerId for Telegram send');
  }
  if(typeof text !== 'string' || !text.trim()) {
    throw new Error('Missing text for Telegram send');
  }

  let capturedMid = null;
  const onMessageSent = (payload) => {
    const msg = payload?.message;
    const sentPeerId = msg?.peerId;
    if(sentPeerId != null && String(sentPeerId) === String(peerId)) {
      if(!msg?.message || msg.message.trim() === text.trim()) {
        capturedMid = payload?.mid ?? msg?.mid ?? msg?.id ?? capturedMid;
      }
    }
  };

  const unsubscribe = backend.events.on(BACKEND_EVENTS.MESSAGE_SENT, onMessageSent);
  try {
    await requireDelivery(backend.messages.sendText({peerId, text}));
  } finally {
    unsubscribe();
  }

  if(capturedMid === null) {
    try {
      const dialog = await backend.dialogs.getDialogOnly(peerId);
      if(dialog?.top_message) {
        capturedMid = dialog.top_message;
      }
    } catch(err) {
      // Optional fallback
    }
  }

  return {
    sent: true,
    peerId,
    sentMid: capturedMid
  };
}

function extractTelegramError(err) {
  if(!err) {
    return 'Forward failed';
  }
  if(typeof err === 'string') {
    return err.trim() || 'Forward failed';
  }
  if(typeof err.type === 'string' && err.type.trim()) {
    return err.code ? `CODE#${err.code} ${err.type.trim()}` : err.type.trim();
  }
  if(typeof err.message === 'string' && err.message.trim()) {
    return err.message.trim();
  }
  return String(err);
}

export async function openTelegramChat({peerId, msgId = null} = {}) {
  if(peerId === null || peerId === undefined || peerId === '') {
    throw new Error('Missing peerId to open Telegram chat');
  }

  const appImManager = await getServices().getAppImManager();
  if(!appImManager || typeof appImManager.setInnerPeer !== 'function') {
    throw new Error('Telegram chat manager is not ready');
  }

  const options = {peerId};
  if(msgId !== null && msgId !== undefined && msgId !== '') {
    const numericMsgId = Number(msgId);
    if(Number.isFinite(numericMsgId)) {
      options.lastMsgId = numericMsgId;
    }
  }

  await appImManager.setInnerPeer(options);
  return {
    opened: true,
    peerId,
    msgId: options.lastMsgId ?? null
  };
}

export async function executeTelegramForward({fromPeerId, targetPeerIds, mids, dropAuthor = false}) {
  if(fromPeerId === null || fromPeerId === undefined || fromPeerId === '') {
    throw new Error('Missing fromPeerId for Telegram forward');
  }
  const normalizedMids = Array.from(new Set((Array.isArray(mids) ? mids : []).filter((m) => m !== null && m !== undefined)))
    .sort((a, b) => Number(a) - Number(b));
  if(normalizedMids.length === 0) {
    throw new Error('No message IDs to forward');
  }
  const targets = Array.isArray(targetPeerIds) ? targetPeerIds.filter((id) => id !== null && id !== undefined && id !== '') : [];
  if(targets.length === 0) {
    throw new Error('No target chats/channels for Telegram forward');
  }

  const results = await Promise.all(targets.map(async(targetPeerId) => {
    try {
      await backend.messages.forward({
        peerId: targetPeerId,
        fromPeerId,
        mids: normalizedMids,
        dropAuthor: Boolean(dropAuthor)
      });
      return {peerId: targetPeerId, ok: true};
    } catch(err) {
      return {
        peerId: targetPeerId,
        ok: false,
        error: extractTelegramError(err)
      };
    }
  }));
  const forwardedCount = results.filter((entry) => entry.ok).length;

  return {
    forwarded: forwardedCount > 0,
    forwardedCount,
    failedCount: targets.length - forwardedCount,
    fromPeerId,
    targetPeerIds: targets,
    mids: normalizedMids,
    results
  };
}

function extractUrlFromRawMessage(msg) {
  const webpageUrl = msg?.media?.webpage?.url;
  if(typeof webpageUrl === 'string' && webpageUrl.trim()) {
    return webpageUrl.trim();
  }
  const text = typeof msg?.message === 'string' ? msg.message : '';
  const entities = Array.isArray(msg?.entities) ? msg.entities : [];
  for(const entity of entities) {
    const entityKind = backend.model.entity.kind(entity);
    if(entityKind === EntityKind.TEXT_URL && typeof entity.url === 'string' && entity.url.trim()) {
      return entity.url.trim();
    }
    if(entityKind === EntityKind.URL && text && typeof entity.offset === 'number' && typeof entity.length === 'number') {
      const candidate = text.slice(entity.offset, entity.offset + entity.length).trim();
      if(candidate) {
        return /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
      }
    }
  }
  const match = text.match(/https?:\/\/[^\s<>()]+/i);
  return match ? match[0].replace(/[),.!?;:]+$/, '') : '';
}

function classifyMessageMedia(media) {
  if(!media || typeof media !== 'object') {
    return {hasMedia: false, mediaType: 'text'};
  }
  const mediaKind = backend.model.media.kind(media);
  if(mediaKind === MediaKind.PHOTO) {
    return {hasMedia: true, mediaType: 'photo'};
  }
  if(mediaKind === MediaKind.DOCUMENT && media.document) {
    const doc = media.document;
    const docType = typeof doc.type === 'string' ? doc.type.toLowerCase() : '';
    const mime = typeof doc.mime_type === 'string' ? doc.mime_type.toLowerCase() : '';
    if(docType === 'video' || docType === 'gif' || docType === 'round' || mime.startsWith('video/')) {
      return {hasMedia: true, mediaType: 'video'};
    }
    if(docType === 'photo' || mime.startsWith('image/')) {
      return {hasMedia: true, mediaType: 'photo'};
    }
    if(docType === 'audio' || docType === 'voice' || mime.startsWith('audio/')) {
      return {hasMedia: true, mediaType: 'audio'};
    }
    return {hasMedia: true, mediaType: 'document'};
  }
  if(mediaKind === MediaKind.WEB_PAGE) {
    return {hasMedia: false, mediaType: 'link'};
  }
  return {hasMedia: false, mediaType: 'text'};
}

export function extractIncomingTelegramMessage(rawMsg) {
  if(!rawMsg || typeof rawMsg !== 'object') {
    return null;
  }
  if(backend.model.message.isService(rawMsg) || backend.model.message.isEmpty(rawMsg)) {
    return null;
  }
  if(backend.model.message.isOut(rawMsg) || backend.model.message.isOutgoing(rawMsg)) {
    return null;
  }
  const peerId = rawMsg.peerId;
  const mid = rawMsg.mid ?? rawMsg.id;
  if(peerId == null || mid == null) {
    return null;
  }

  const {hasMedia, mediaType} = classifyMessageMedia(rawMsg.media);
  const text = typeof rawMsg.message === 'string' ? rawMsg.message : '';
  const url = extractUrlFromRawMessage(rawMsg);
  const peer = backend.peers.peekPeer(peerId);
  const peerTitle = peer ? formatPeerTitle(peer, peerId, classifyPeer(peer, peerId, null)) : '';

  return {
    peerId,
    mid,
    groupedId: rawMsg.grouped_id ? String(rawMsg.grouped_id) : null,
    text,
    url,
    peerTitle,
    author: typeof rawMsg.post_author === 'string' && rawMsg.post_author.trim() ? rawMsg.post_author.trim() : peerTitle,
    hasMedia,
    mediaType,
    replyToMsgId: rawMsg.reply_to?.reply_to_msg_id ?? rawMsg.replyToMsgId ?? null,
    date: Number(rawMsg.date) || Math.floor(Date.now() / 1000),
    isOutgoing: false,
    isService: false
  };
}

export function destroyTelegramAutomationRuntime() {
  while(runtimeState.cleanups.length) {
    const fn = runtimeState.cleanups.pop();
    try {
      fn();
    } catch(err) {
      // Ignore cleanup errors
    }
  }
  runtimeState.recentIncomingKeys.clear();
  runtimeState.shouldWatchIncoming = false;
  runtimeState.initialized = false;
}

export async function initTelegramAutomationRuntime() {
  destroyTelegramAutomationRuntime();

  const services = getServices();
  const automationApi = services.getAutomationApi();
  if(!automationApi) {
    return {active: false};
  }

  const reportMessage = (rawMsg, {isEdit = false} = {}) => {
    if(!runtimeState.shouldWatchIncoming) {
      return;
    }
    const extracted = extractIncomingTelegramMessage(rawMsg);
    if(!extracted) {
      return;
    }
    const dedupeKey = isEdit
      ? `${extracted.peerId}:${extracted.mid}:edit:${extracted.hasMedia ? '1' : '0'}:${extracted.mediaType}:${extracted.text}`
      : `${extracted.peerId}:${extracted.mid}`;
    if(runtimeState.recentIncomingKeys.has(dedupeKey)) {
      return;
    }
    runtimeState.recentIncomingKeys.add(dedupeKey);
    if(runtimeState.recentIncomingKeys.size > MAX_RECENT_INCOMING) {
      const oldest = runtimeState.recentIncomingKeys.values().next().value;
      runtimeState.recentIncomingKeys.delete(oldest);
    }
    automationApi.reportTelegramIncoming?.({
      ...extracted,
      isEdit: Boolean(isEdit)
    });
  };

  if(typeof automationApi.onStateChange === 'function') {
    const unsubState = automationApi.onStateChange((state) => {
      runtimeState.shouldWatchIncoming = Boolean(state?.hasTelegramWatchers);
    });
    if(typeof unsubState === 'function') {
      runtimeState.cleanups.push(unsubState);
    }
  }

  if(typeof automationApi.getState === 'function') {
    void Promise.resolve(automationApi.getState()).then((initial) => {
      runtimeState.shouldWatchIncoming = Boolean(initial?.hasTelegramWatchers);
    }).catch(() => {});
  }

  if(typeof automationApi.onTelegramRequest === 'function') {
    const unsubReq = automationApi.onTelegramRequest(async(req) => {
      const requestId = req?.requestId;
      if(!requestId) {
        return;
      }
      try {
        let result;
        if(req.action === 'listPeers') {
          const peers = await listCachedTelegramPeers();
          result = {peers};
        } else if(req.action === 'send') {
          result = await executeTelegramSend(req.payload || {});
        } else if(req.action === 'forward') {
          result = await executeTelegramForward(req.payload || {});
        } else if(req.action === 'openChat') {
          result = await openTelegramChat(req.payload || {});
        } else {
          throw new Error(`Unsupported Telegram automation action: ${String(req.action)}`);
        }
        automationApi.sendTelegramResponse?.({requestId, ok: true, result});
      } catch(err) {
        automationApi.sendTelegramResponse?.({
          requestId,
          ok: false,
          error: err?.message || 'Telegram automation action failed'
        });
      }
    });
    if(typeof unsubReq === 'function') {
      runtimeState.cleanups.push(unsubReq);
    }
  }

  runtimeState.cleanups.push(
    backend.events.on(BACKEND_EVENTS.HISTORY_APPEND, ({message} = {}) => reportMessage(message)),
    backend.events.on(BACKEND_EVENTS.HISTORY_MULTIAPPEND, (message) => reportMessage(message)),
    backend.events.on(BACKEND_EVENTS.MESSAGE_EDIT, (payload = {}) => reportMessage(payload.message, {isEdit: true}))
  );

  runtimeState.initialized = true;
  return {active: true, destroy: destroyTelegramAutomationRuntime};
}

if(import.meta.hot) {
  import.meta.hot.accept();
}
