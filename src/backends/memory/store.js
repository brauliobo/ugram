import {createMemoryAuth} from './services/auth';
import {BACKEND_EVENTS} from '@backend/contract/events';
import {memoryDialogModel} from './model/core';
import {ConnectionState} from '@backend/model';
import {
  deepFreeze,
  makeMemoryChat,
  makeMemoryDialog,
  makeMemoryFullPeer,
  makeMemoryMessage,
  makeMemoryPhoto,
  makeMemoryServiceMessage,
  makeMemoryUser,
  memoryDialogIndex
} from './entities';

export function createMemoryStore(options, events) {
  const myId = options.myId ?? 1;
  const users = new Map();
  const chats = new Map();
  const members = new Map();
  const fullPeers = new Map();
  const dialogs = new Map();
  const messagesByPeer = new Map();
  const typingsByPeer = new Map();
  const files = new Map();
  const state = new Map();
  const mutedUntil = new Map();
  const stateSubscribers = new Set();
  const commonSettingsSubscribers = new Set();
  const peerSubscribers = new Set();
  const dialogSubscribers = new Set();
  const historySubscribers = new Set();

  let nextMessageId = options.initialMessageId ?? 1000;
  let commonSettings = deepFreeze({
    theme: 'day',
    animationsEnabled: true,
    ...(options.commonSettings || {})
  });

  // Seed default self user so session/users/peers work out of the box
  const selfUser = makeMemoryUser({
    id: myId,
    firstName: options.selfFirstName ?? 'Alex',
    lastName: options.selfLastName ?? 'Mercer',
    handle: options.selfHandle ?? 'alex',
    status: 'online',
    flags: {self: true, contact: true}
  });
  users.set(myId, selfUser);
  fullPeers.set(myId, makeMemoryFullPeer({id: myId, isUser: true, bio: 'Memory self account'}));

  function putUser(spec) {
    const user = spec.entityType ? deepFreeze(spec) : makeMemoryUser(spec);
    users.set(user.id, user);
    if(!fullPeers.has(user.id)) {
      fullPeers.set(user.id, makeMemoryFullPeer({id: user.id, isUser: true, bio: user.bio}));
    }
    notifyPeers(user.id);
    return user;
  }

  function putChat(spec) {
    const chat = spec.entityType ? deepFreeze(spec) : makeMemoryChat(spec);
    const peerId = -Math.abs(chat.id);
    chats.set(chat.id, chat);
    if(!members.has(peerId)) members.set(peerId, new Map());
    const full = fullPeers.get(peerId);
    if(full) {
      fullPeers.set(peerId, deepFreeze({...full, memberCount: chat.memberCount}));
    } else {
      fullPeers.set(peerId, makeMemoryFullPeer({
        id: chat.id,
        isUser: false,
        about: chat.about,
        memberCount: chat.memberCount,
        flags: {canViewParticipants: true}
      }));
    }
    notifyPeers(peerId);
    return chat;
  }

  function getPeer(peerId) {
    const numeric = Number(peerId);
    if(!numeric) return undefined;
    if(numeric > 0) return users.get(numeric);
    return chats.get(Math.abs(numeric));
  }

  function dropDialog(peerId) {
    const dialog = dialogs.get(peerId);
    if(dialogs.delete(peerId)) notifyDialogs(peerId);
    return dialog;
  }

  function putDialog(spec) {
    const dialog = spec.entityType ? deepFreeze(spec) : makeMemoryDialog(spec);
    dialogs.set(dialog.peerId, dialog);
    notifyDialogs(dialog.peerId);
    return dialog;
  }

  function ensureDialog(peerId, overrides = {}) {
    const existing = dialogs.get(peerId);
    if(existing) {
      const updated = makeMemoryDialog({
        peerId: existing.peerId,
        folderId: existing.folderId,
        topMessageId: existing.topMessageId,
        unreadCount: existing.unreadCount,
        readInboxMaxId: existing.readInboxMaxId,
        readOutboxMaxId: existing.readOutboxMaxId,
        notifyMuted: existing.notifyMuted,
        draft: existing.draft,
        flags: existing.flags,
        ...overrides
      });
      dialogs.set(peerId, updated);
      notifyDialogs(peerId);
      return updated;
    }
    return putDialog({peerId, ...overrides});
  }

  function getMessagesMap(peerId) {
    let map = messagesByPeer.get(peerId);
    if(!map) {
      map = new Map();
      messagesByPeer.set(peerId, map);
    }
    return map;
  }

  function allocateMessageId() {
    return ++nextMessageId;
  }

  function putMessage(msg) {
    const frozen = deepFreeze(msg);
    const map = getMessagesMap(frozen.peerId);
    map.set(frozen.id, frozen);
    const currentDialog = dialogs.get(frozen.peerId);
    const isIncoming = !frozen.flags.outgoing;
    ensureDialog(frozen.peerId, {
      topMessageId: Math.max(currentDialog?.topMessageId || 0, frozen.id),
      unreadCount: (currentDialog?.unreadCount || 0) + (isIncoming && frozen.flags.unread ? 1 : 0)
    });
    notifyHistory(frozen.peerId);
    return frozen;
  }

  function appendMessage(message) {
    const {peerId, id: mid} = putMessage(message);
    events.dispatch(BACKEND_EVENTS.HISTORY_APPEND, {storageKey: `memory:${peerId}`, peerId, mid, message});
    return message;
  }

  function editMessage(peerId, mid, body, {editedAt = Math.floor(Date.now() / 1000), formatRuns} = {}) {
    const messages = messagesByPeer.get(peerId);
    const existing = messages?.get(mid);
    if(!existing) throw new Error(`Memory message ${peerId}:${mid} not found`);
    const message = makeMemoryMessage({...existing, body, editedAt, formatRuns: formatRuns ?? existing.formatRuns});
    messages.set(mid, message);
    notifyHistory(peerId);
    events.dispatch(BACKEND_EVENTS.HISTORY_EDIT, {peerId, mid, message});
    events.dispatch(BACKEND_EVENTS.MESSAGE_EDIT, {storageKey: `memory:${peerId}`, peerId, mid, message});
    return message;
  }

  function deleteMessages(peerId, mids) {
    const messages = messagesByPeer.get(peerId);
    const deleted = new Set();
    let unreadCount = dialogs.get(peerId)?.unreadCount;
    for(const mid of mids) {
      const message = messages?.get(mid);
      if(!message) continue;
      if(!message.flags.outgoing && message.flags.unread) --unreadCount;
      messages.delete(mid);
      deleted.add(mid);
    }
    if(deleted.size) {
      ensureDialog(peerId, {topMessageId: getOrderedMessages(peerId)[0]?.id ?? 0, unreadCount});
      notifyHistory(peerId);
      events.dispatch(BACKEND_EVENTS.HISTORY_DELETE, {peerId, msgs: deleted});
    }
    return deleted;
  }

  function getOrderedMessages(peerId) {
    const map = messagesByPeer.get(peerId);
    if(!map) return [];
    return [...map.values()].sort((a, b) => b.id - a.id);
  }

  function getOrderedDialogs(folderId = 0) {
    return [...dialogs.values()]
      .filter((d) => d.folderId === folderId)
      .sort((a, b) => memoryDialogIndex(b) - memoryDialogIndex(a));
  }

  function notifyPeers(peerId) {
    for(const listener of peerSubscribers) listener(peerId);
  }

  function notifyDialogs(peerId) {
    for(const listener of dialogSubscribers) listener(peerId);
  }

  function notifyHistory(peerId) {
    for(const listener of historySubscribers) listener(peerId);
  }

  function setStateKey(key, value) {
    const frozen = deepFreeze(value);
    state.set(key, frozen);
    for(const listener of stateSubscribers) listener({paths: [[key]]});
    return frozen;
  }

  function setCommonSettings(next) {
    commonSettings = deepFreeze({...commonSettings, ...next});
    for(const listener of commonSettingsSubscribers) listener(commonSettings);
    return commonSettings;
  }

  return {
    myId,
    auth: createMemoryAuth(myId, options.auth),
    connection: Object.freeze({status: ConnectionState.CONNECTED, offline: false}),
    users,
    chats,
    members,
    fullPeers,
    dialogs,
    messagesByPeer,
    typingsByPeer,
    files,
    state,
    mutedUntil,
    isPeerMuted: (peerId) => mutedUntil.get(peerId) > Date.now() / 1000,
    stateSubscribers,
    commonSettingsSubscribers,
    peerSubscribers,
    dialogSubscribers,
    historySubscribers,
    getCommonSettings: () => commonSettings,
    setCommonSettings,
    setStateKey,
    putUser,
    putChat,
    getPeer,
    putDialog,
    dropDialog,
    ensureDialog,
    getMessagesMap,
    allocateMessageId,
    putMessage,
    appendMessage,
    editMessage,
    deleteMessages,
    getOrderedMessages,
    getOrderedDialogs,
    getDialogs: ({folderId, query, cursor, limit, unreadOnly, cachedOnly, keepPeerIds = []} = {}) => {
      let items = cachedOnly && folderId === undefined ? [...dialogs.values()] : getOrderedDialogs(folderId);
      let unreadPeerIds;
      if(unreadOnly) {
        unreadPeerIds = items.filter(memoryDialogModel.isUnread).map((dialog) => dialog.peerId);
        const included = new Set([...unreadPeerIds, ...keepPeerIds]);
        items = items.filter((dialog) => included.has(dialog.peerId));
      }
      if(query) {
        const needle = query.toLowerCase();
        items = items.filter(({peerId}) => {
          const peer = getPeer(peerId);
          return [peer.firstName, peer.lastName, peer.title].filter(Boolean).join(' ').toLowerCase().includes(needle);
        });
      }
      const count = items.length;
      if(cursor) items = items.filter((dialog) => memoryDialogModel.getIndex(dialog) < cursor);
      const page = items.slice(0, limit ?? (cachedOnly ? count : 50));
      return {dialogs: page, isTopEnd: count === items.length, isEnd: page.length === items.length, count, unreadPeerIds};
    },
    makeMemoryUser,
    makeMemoryChat,
    makeMemoryFullPeer,
    makeMemoryMessage,
    makeMemoryPhoto,
    makeMemoryServiceMessage,
    makeMemoryDialog
  };
}
