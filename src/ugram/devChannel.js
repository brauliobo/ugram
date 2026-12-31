import {MULTIMODAL_MODES} from '@/ugram/multimodal/constants';
import {getPlatformId, isNativeDesktop} from '@/ugram/platform';
import multimodalController from '@/ugram/multimodal/controller';
import backend from '@backend';

const DEV_CHANNEL_STATE_KEY = Symbol.for('ugram.devChannel.state');
const DEV_BROADCAST_CHANNEL = 'ugram-dev-channel';
const DEV_CHANNEL_VERSION = '1.0.0';
const MAX_EVENTS = 200;

const channelState = globalThis[DEV_CHANNEL_STATE_KEY] || (globalThis[DEV_CHANNEL_STATE_KEY] = {
  version: DEV_CHANNEL_VERSION,
  hmrRevision: 0,
  initialized: false,
  events: [],
  eventListeners: new Set(),
  broadcastChannel: null,
  postMessageHandler: null,
  hmrListenerBound: false,
  impl: null
});

function isElementVisible(el) {
  if(!(el instanceof HTMLElement)) {
    return false;
  }
  if(el.hidden || el.style.display === 'none' || el.style.visibility === 'hidden') {
    return false;
  }
  if(typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    const computed = window.getComputedStyle(el);
    if(computed.display === 'none' || computed.visibility === 'hidden' || computed.opacity === '0') {
      return false;
    }
  }
  return true;
}

function getAuthSnapshot() {
  const hasAuthClass = typeof document !== 'undefined' && document.body?.classList?.contains('has-auth-pages');
  const authPagesEl = typeof document !== 'undefined' ? document.getElementById('auth-pages') : null;
  const pageChatsEl = typeof document !== 'undefined' ? document.getElementById('page-chats') : null;
  const chatsVisible = Boolean(pageChatsEl && pageChatsEl.style.display !== 'none' && !hasAuthClass);

  let page = 'unknown';
  if(chatsVisible) {
    page = 'chats';
  } else if(authPagesEl || hasAuthClass) {
    page = 'auth';
  }

  return {
    isSignedIn: chatsVisible,
    page
  };
}

function getActiveChatSnapshot() {
  const chat = typeof window !== 'undefined' ? window.appImManager?.chat : null;
  const peerId = chat?.peerId || null;
  const threadId = chat?.threadId || null;
  let title = '';

  if(typeof document !== 'undefined') {
    const titleEl = document.querySelector('#column-center .chat-info .peer-title, #column-center .topbar .peer-title');
    if(titleEl) {
      title = (titleEl.textContent || '').trim();
    }
  }

  let draftText = '';
  const inputEl = chat?.input?.messageInput;
  if(inputEl) {
    draftText = (inputEl.textContent || inputEl.value || '').trim();
  }

  const visibleMessageCount = typeof document !== 'undefined' ?
    document.querySelectorAll('#column-center .bubbles .bubble[data-mid]').length :
    0;

  return {
    peerId,
    threadId,
    title,
    draftText,
    visibleMessageCount
  };
}

function emitEventImpl(type, detail = {}) {
  const entry = {
    id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type: String(type || 'custom'),
    detail,
    timestamp: Date.now()
  };
  channelState.events.push(entry);
  if(channelState.events.length > MAX_EVENTS) {
    channelState.events.splice(0, channelState.events.length - MAX_EVENTS);
  }
  channelState.eventListeners.forEach((fn) => {
    try {
      fn(entry);
    } catch(err) {
      // Never let a listener break the dev channel
    }
  });
  return entry;
}

function recentEventsImpl(limit = 50) {
  const n = Math.max(1, Number(limit) || 50);
  return channelState.events.slice(-n);
}

function subscribeEventsImpl(fn) {
  if(typeof fn !== 'function') {
    return () => {};
  }
  channelState.eventListeners.add(fn);
  return () => {
    channelState.eventListeners.delete(fn);
  };
}

async function listDialogsImpl(limit = 20) {
  const max = Math.max(1, Number(limit) || 20);
  const results = [];

  try {
    const appDialogsManager = typeof window !== 'undefined' ? window.appDialogsManager : null;
    const sortedList = appDialogsManager?.xd?.sortedList;
    if(sortedList && sortedList.elements instanceof Map) {
      for(const [peerId, item] of sortedList.elements.entries()) {
        if(results.length >= max) break;
        const dom = item?.dom;
        const title = (dom?.titleSpan?.textContent || dom?.listEl?.querySelector?.('.peer-title')?.textContent || '').trim();
        const unreadText = (dom?.unreadBadge?.textContent || '').trim();
        results.push({
          peerId,
          title,
          unreadCount: Number.parseInt(unreadText, 10) || 0
        });
      }
      if(results.length) {
        return results;
      }
    }
  } catch(err) {
    // Fall through to manager or DOM lookup
  }

  try {
    const rootScope = typeof window !== 'undefined' ? window.rootScope : null;
    const getDialogs = rootScope ? backend.messages.getDialogs : null;
    if(typeof getDialogs === 'function') {
      const response = await getDialogs({limit: max});
      const dialogs = Array.isArray(response?.dialogs) ? response.dialogs : (Array.isArray(response) ? response : []);
      if(dialogs.length) {
        return dialogs.slice(0, max).map((dialog) => ({
          peerId: dialog.peerId,
          title: dialog.title || '',
          unreadCount: dialog.unread_count || 0,
          topMessage: dialog.top_message || null
        }));
      }
    }
  } catch(err) {
    // Fall through to DOM inspection when unauthenticated
  }

  if(typeof document !== 'undefined') {
    const rows = document.querySelectorAll('#chatlist-container .chatlist-chat, .chatlist .chatlist-chat');
    for(const row of Array.from(rows).slice(0, max)) {
      const peerId = row.getAttribute('data-peer-id') || null;
      const title = (row.querySelector('.peer-title')?.textContent || '').trim();
      const unreadText = (row.querySelector('.dialog-subtitle-badge')?.textContent || '').trim();
      results.push({
        peerId: peerId && /^-?\d+$/.test(peerId) ? Number(peerId) : peerId,
        title,
        unreadCount: Number.parseInt(unreadText, 10) || 0
      });
    }
  }

  return results;
}

async function openPeerImpl(peerId, opts = {}) {
  const appImManager = typeof window !== 'undefined' ? window.appImManager : null;
  if(!appImManager || typeof appImManager.setInnerPeer !== 'function') {
    return {ok: false, reason: 'appImManager unavailable'};
  }
  await appImManager.setInnerPeer({peerId, ...opts});
  emitEventImpl('telegram:openPeer', {peerId});
  return {ok: true, peerId};
}

function setDraftImpl(text, clear = true) {
  const input = typeof window !== 'undefined' ? window.appImManager?.chat?.input : null;
  if(!input || typeof input.setInputValue !== 'function') {
    return {ok: false, reason: 'No active chat input'};
  }
  input.setInputValue(String(text ?? ''), Boolean(clear), true);
  emitEventImpl('telegram:setDraft', {length: String(text ?? '').length});
  return {ok: true};
}

async function sendMessageImpl(peerId, text) {
  let targetPeerId = peerId;
  let messageText = text;
  if(messageText === undefined && typeof peerId === 'string') {
    messageText = peerId;
    targetPeerId = window.appImManager?.chat?.peerId;
  }
  if(!targetPeerId) {
    targetPeerId = window.appImManager?.chat?.peerId;
  }
  if(!targetPeerId) {
    return {ok: false, reason: 'No target peerId'};
  }
  const sendText = typeof window !== 'undefined' && window.rootScope ? backend.messages.sendText : null;
  if(typeof sendText !== 'function') {
    return {ok: false, reason: 'appMessagesManager.sendText unavailable'};
  }
  const cleanText = String(messageText ?? '');
  await sendText({peerId: targetPeerId, text: cleanText});
  emitEventImpl('telegram:sendMessage', {peerId: targetPeerId, length: cleanText.length});
  return {ok: true, peerId: targetPeerId, text: cleanText};
}

function getMessagesImpl(limit = 20) {
  const max = Math.max(1, Number(limit) || 20);
  if(typeof document === 'undefined') {
    return [];
  }
  const bubbles = Array.from(document.querySelectorAll('#column-center .bubbles .bubble[data-mid], .bubbles .bubble[data-mid]'));
  return bubbles.slice(-max).map((bubble) => {
    const midAttr = bubble.getAttribute('data-mid');
    const peerAttr = bubble.getAttribute('data-peer-id');
    const textEl = bubble.querySelector('.message, .translatable-message');
    const timeEl = bubble.querySelector('.time-inner');
    return {
      mid: midAttr && /^\d+$/.test(midAttr) ? Number(midAttr) : midAttr,
      peerId: peerAttr && /^-?\d+$/.test(peerAttr) ? Number(peerAttr) : peerAttr,
      text: (textEl?.textContent || '').trim(),
      isOut: bubble.classList.contains('is-out'),
      timestamp: (timeEl?.textContent || '').trim()
    };
  });
}

function queryDomImpl(selector, limit = 20) {
  if(typeof document === 'undefined' || typeof selector !== 'string' || !selector.trim()) {
    return [];
  }
  const max = Math.max(1, Number(limit) || 20);
  const nodes = Array.from(document.querySelectorAll(selector)).slice(0, max);
  return nodes.map((node) => {
    const rect = typeof node.getBoundingClientRect === 'function' ? node.getBoundingClientRect() : {x: 0, y: 0, width: 0, height: 0};
    return {
      tag: node.tagName ? node.tagName.toLowerCase() : '',
      id: node.id || '',
      className: typeof node.className === 'string' ? node.className : '',
      text: (node.textContent || '').trim().slice(0, 240),
      rect: {
        x: Math.round(rect.x || rect.left || 0),
        y: Math.round(rect.y || rect.top || 0),
        width: Math.round(rect.width || 0),
        height: Math.round(rect.height || 0)
      },
      visible: isElementVisible(node)
    };
  });
}

function clickImpl(selector) {
  if(typeof document === 'undefined' || typeof selector !== 'string' || !selector.trim()) {
    return {clicked: false, reason: 'Invalid selector'};
  }
  const matches = Array.from(document.querySelectorAll(selector));
  if(!matches.length) {
    return {clicked: false, reason: 'No element matched selector', selector};
  }
  const target = matches.find((el) => isElementVisible(el)) || matches[0];
  if(typeof target.click === 'function') {
    target.click();
    emitEventImpl('dom:click', {selector});
    return {
      clicked: true,
      selector,
      tag: target.tagName ? target.tagName.toLowerCase() : '',
      text: (target.textContent || '').trim().slice(0, 120)
    };
  }
  return {clicked: false, reason: 'Matched node is not clickable', selector};
}

function getStateImpl() {
  const mm = multimodalController.getState();
  const activeChatFull = getActiveChatSnapshot();
  const platform = getPlatformId();
  const isElectron = isNativeDesktop();

  return {
    activeMode: mm.activeMode,
    platform,
    isElectron,
    auth: getAuthSnapshot(),
    activeChat: {
      peerId: activeChatFull.peerId,
      threadId: activeChatFull.threadId,
      title: activeChatFull.title
    },
    multimodal: mm,
    bridgeCount: mm.bridgeHistory.length,
    hmrRevision: channelState.hmrRevision,
    url: typeof window !== 'undefined' ? window.location?.href || '' : '',
    title: typeof document !== 'undefined' ? document.title || '' : ''
  };
}

function buildImplementation() {
  const impl = {
    state: () => getStateImpl(),
    mode: {
      get: () => multimodalController.getState().activeMode,
      switch: (mode) => multimodalController.switchMode(mode),
      list: () => MULTIMODAL_MODES.slice(),
      navigate: (mode, url) => multimodalController.navigate(mode, url),
      reload: (mode, ignoreCache) => multimodalController.reload(mode, ignoreCache),
      goBack: (mode) => multimodalController.goBack(mode),
      goForward: (mode) => multimodalController.goForward(mode),
      openBridge: () => multimodalController.openBridge(),
      closeBridge: () => multimodalController.closeBridge()
    },
    bridge: {
      share: (payload) => multimodalController.share(payload),
      history: (limit) => multimodalController.getHistory(limit),
      clear: () => multimodalController.clearHistory(),
      deliver: (id, target, opts) => multimodalController.deliver(id, target, opts)
    },
    accounts: {
      list: (mode) => multimodalController.listAccounts(mode),
      refresh: () => multimodalController.refreshTelegramAccounts(),
      add: (mode, label) => multimodalController.addAccount(mode, label),
      switch: (mode, accountId) => multimodalController.switchAccount(mode, accountId),
      rename: (mode, accountId, label) => multimodalController.renameAccount(mode, accountId, label),
      remove: (mode, accountId) => multimodalController.removeAccount(mode, accountId)
    },
    telegram: {
      listDialogs: (limit) => listDialogsImpl(limit),
      openPeer: (peerId, opts) => openPeerImpl(peerId, opts),
      getActiveChat: () => getActiveChatSnapshot(),
      setDraft: (text, clear) => setDraftImpl(text, clear),
      sendMessage: (peerId, text) => sendMessageImpl(peerId, text),
      getMessages: (limit) => getMessagesImpl(limit),
      queryDom: (selector, limit) => queryDomImpl(selector, limit),
      click: (selector) => clickImpl(selector)
    },
    events: {
      recent: (limit) => recentEventsImpl(limit),
      emit: (type, detail) => emitEventImpl(type, detail),
      subscribe: (fn) => subscribeEventsImpl(fn)
    }
  };

  impl.dispatch = async(method, params = {}) => {
    const p = params && typeof params === 'object' ? params : {};
    switch(method) {
      case 'ping':
        return {pong: true, version: channelState.version, hmrRevision: channelState.hmrRevision};
      case 'state':
        return impl.state();
      case 'mode.get':
        return impl.mode.get();
      case 'mode.switch':
        return impl.mode.switch(p.mode ?? params);
      case 'mode.list':
        return impl.mode.list();
      case 'mode.navigate':
        return impl.mode.navigate(p.mode, p.url);
      case 'mode.reload':
        return impl.mode.reload(p.mode, p.ignoreCache);
      case 'mode.goBack':
        return impl.mode.goBack(p.mode);
      case 'mode.goForward':
        return impl.mode.goForward(p.mode);
      case 'mode.openBridge':
        return impl.mode.openBridge();
      case 'mode.closeBridge':
        return impl.mode.closeBridge();
      case 'bridge.share':
        return impl.bridge.share(p);
      case 'bridge.history':
        return impl.bridge.history(p.limit);
      case 'bridge.clear':
        return impl.bridge.clear();
      case 'bridge.deliver':
        return impl.bridge.deliver(p.id, p.target, p.opts);
      case 'accounts.list':
        if(!p.mode || p.mode === 'telegram') {
          await multimodalController.refreshTelegramAccounts();
        }
        return impl.accounts.list(p.mode);
      case 'accounts.refresh':
        return impl.accounts.refresh();
      case 'accounts.add':
        return impl.accounts.add(p.mode, p.label);
      case 'accounts.switch':
        return impl.accounts.switch(p.mode, p.accountId);
      case 'accounts.rename':
        return impl.accounts.rename(p.mode, p.accountId, p.label);
      case 'accounts.remove':
        return impl.accounts.remove(p.mode, p.accountId);
      case 'telegram.listDialogs':
        return impl.telegram.listDialogs(p.limit);
      case 'telegram.openPeer':
        return impl.telegram.openPeer(p.peerId, p.opts);
      case 'telegram.getActiveChat':
        return impl.telegram.getActiveChat();
      case 'telegram.setDraft':
        return impl.telegram.setDraft(p.text, p.clear);
      case 'telegram.sendMessage':
        return impl.telegram.sendMessage(p.peerId, p.text);
      case 'telegram.getMessages':
        return impl.telegram.getMessages(p.limit);
      case 'telegram.queryDom':
        return impl.telegram.queryDom(p.selector, p.limit);
      case 'telegram.click':
        return impl.telegram.click(p.selector);
      case 'events.recent':
        return impl.events.recent(p.limit);
      case 'events.emit':
        return impl.events.emit(p.type, p.detail);
      default:
        throw new Error(`Unknown dev channel method: ${String(method)}`);
    }
  };

  return impl;
}

async function handleControlRequest(payload) {
  const id = payload?.id ?? null;
  const method = payload?.method;
  const params = payload?.params;
  try {
    const result = await channelState.impl.dispatch(method, params);
    return {
      type: 'ugram:control:response',
      id,
      ok: true,
      result
    };
  } catch(err) {
    return {
      type: 'ugram:control:response',
      id,
      ok: false,
      error: err instanceof Error ? err.message : String(err)
    };
  }
}

function createNamespaceFacade(namespace, methods) {
  const proxy = {};
  for(const method of methods) {
    proxy[method] = (...args) => channelState.impl[namespace][method](...args);
  }
  return proxy;
}

function createFacade() {
  return {
    get version() {
      return channelState.version;
    },
    get hmrRevision() {
      return channelState.hmrRevision;
    },
    state: () => channelState.impl.state(),
    mode: createNamespaceFacade('mode', ['get', 'switch', 'list', 'navigate', 'reload', 'goBack', 'goForward', 'openBridge', 'closeBridge']),
    accounts: createNamespaceFacade('accounts', ['list', 'refresh', 'add', 'switch', 'rename', 'remove']),
    bridge: createNamespaceFacade('bridge', ['share', 'history', 'clear', 'deliver']),
    telegram: createNamespaceFacade('telegram', ['listDialogs', 'openPeer', 'getActiveChat', 'setDraft', 'sendMessage', 'getMessages', 'queryDom', 'click']),
    events: createNamespaceFacade('events', ['recent', 'emit', 'subscribe']),
    dispatch: (...args) => channelState.impl.dispatch(...args)
  };
}

function bindTransports() {
  // 1. BroadcastChannel
  if(!channelState.broadcastChannel && typeof BroadcastChannel === 'function') {
    try {
      const channel = new BroadcastChannel(DEV_BROADCAST_CHANNEL);
      channel.onmessage = async(event) => {
        const msg = event?.data;
        if(!msg || typeof msg !== 'object') return;
        if(msg.type !== 'ugram:control:request' && !msg.method) return;
        if(msg.type === 'ugram:control:response') return;
        const response = await handleControlRequest(msg);
        try {
          channel.postMessage(response);
        } catch(err) {
          // Ignore closed channel error
        }
      };
      channelState.broadcastChannel = channel;
    } catch(err) {
      channelState.broadcastChannel = null;
    }
  }

  // 2. window.postMessage (same-origin dev tools)
  if(!channelState.postMessageHandler && typeof window !== 'undefined') {
    const onMessage = async(event) => {
      if(event.origin && window.location?.origin && event.origin !== 'null' && event.origin !== window.location.origin) {
        return;
      }
      const msg = event?.data;
      if(!msg || typeof msg !== 'object' || msg.type !== 'ugram:control:request') {
        return;
      }
      const response = await handleControlRequest(msg);
      const replyTarget = event.source && typeof event.source.postMessage === 'function' ? event.source : window;
      try {
        replyTarget.postMessage(response, event.origin && event.origin !== 'null' ? event.origin : '*');
      } catch(err) {
        // Ignore postMessage errors
      }
    };
    window.addEventListener('message', onMessage);
    channelState.postMessageHandler = onMessage;
  }

  // 3. Vite HMR custom event channel
  if(import.meta.hot && !channelState.hmrListenerBound) {
    channelState.hmrListenerBound = true;
    import.meta.hot.on('ugram:control:request', async(payload) => {
      const response = await handleControlRequest(payload);
      import.meta.hot.send('ugram:control:response', response);
    });
  }
}

export function resetDevChannelForTests() {
  if(channelState.broadcastChannel) {
    try {
      channelState.broadcastChannel.close();
    } catch(err) {
      // Ignore
    }
    channelState.broadcastChannel = null;
  }
  if(channelState.postMessageHandler && typeof window !== 'undefined') {
    window.removeEventListener('message', channelState.postMessageHandler);
    channelState.postMessageHandler = null;
  }
  channelState.hmrRevision = 0;
  channelState.initialized = false;
  channelState.events = [];
  channelState.eventListeners.clear();
  channelState.impl = null;
  if(typeof window !== 'undefined') {
    delete window.__ugram;
  }
}

export function initUgramDevChannel() {
  channelState.impl = buildImplementation();
  channelState.hmrRevision = (channelState.hmrRevision || 0) + 1;

  if(typeof window !== 'undefined') {
    if(!window.__ugram) {
      window.__ugram = createFacade();
    }
  }

  bindTransports();
  channelState.initialized = true;
  emitEventImpl('devChannel:ready', {hmrRevision: channelState.hmrRevision});

  return typeof window !== 'undefined' ? window.__ugram : createFacade();
}

export default initUgramDevChannel;

if(import.meta.hot) {
  import.meta.hot.accept((newMod) => {
    if(newMod?.initUgramDevChannel && channelState.initialized) {
      newMod.initUgramDevChannel();
    }
  });
}
