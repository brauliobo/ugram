import rootScope from '@lib/rootScope';
import setDeepProperty, {joinDeepPath, splitDeepPath} from '@helpers/object/setDeepProperty';
import getThumbKey from '@lib/storages/utils/thumbs/getThumbKey';
import {NULL_PEER_ID, THUMB_TYPE_FULL} from '@appManagers/constants';
import generateEmptyThumb from '@lib/storages/utils/thumbs/generateEmptyThumb';
import getStickerThumbKey from '@lib/storages/utils/thumbs/getStickerThumbKey';
import callbackify from '@helpers/callbackify';
import isLegacyMessageId from '@appManagers/utils/messageId/isLegacyMessageId';
import isEphemeralMessage from '@appManagers/utils/messages/isEphemeralMessage';
import {forgetLoadedURL} from '@helpers/dom/loadedUrlCache';
import {touchSharedObjectURL} from '@helpers/objectUrl';
import {isObjectURL} from '@helpers/objectUrlUtils';
import {setAppStateSilent} from '@stores/appState';
import getObjectKeysAndSort from '@helpers/object/getObjectKeysAndSort';
import {getPeer as getStoredPeer, reconcilePeer, reconcilePeers} from '@stores/peers';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import {createProxiedManagersForAccount} from '@lib/getProxiedManagers';
import {
  _changeHistoryStorageKey,
  _deleteHistoryStorage,
  _useHistoryStorage
} from '@stores/historyStorages';
import {
  reconcileCommunityDialog,
  reconcileCommunityDialogs,
  reconcileCommunityFull,
  reconcileCommunityFulls,
  reconcileCommunityPeerLinkRequests,
  reconcileCommunityPeerLinkRequestsState
} from '@stores/communities';
import {
  getDialog as getStoredDialog,
  parseDialogListKey,
  reconcileDialog,
  reconcileDialogList,
  reconcileDialogLists,
  reconcileDialogs
} from '@stores/dialogs';
import SlicedArray from '@helpers/slicedArray';
import {createHistoryStorageSearchSlicedArray} from '@appManagers/utils/messages/createHistoryStorage';
import {
  deleteObjectURLMirrorValue,
  reconcileObjectURLMirrorSnapshot,
  reconcileObjectURLMirrorValue
} from '@lib/apiManagerProxyUtils';

export function createOnMirrorTask(proxy) {
  return (payload) => {
    const {name, key, value, accountNumber} = payload;
    if(payload.previousUrl) {
      forgetLoadedURL(payload.previousUrl);
    }
    payload.previousUrls?.forEach(forgetLoadedURL);
    const isSettingsUpdate = name === 'state' && key === 'settings';
    if(!isSettingsUpdate && accountNumber !== getCurrentAccount()) {
      return;
    }
    const handler = proxy.processMirrorTaskMap[name];
    const result = handler?.call(proxy.processMirrorTaskMap, payload);
    if(result === false) {
      return;
    }
    if(payload.batch) {
      const mirror = proxy.mirrors[name] ?? (proxy.mirrors[name] = {});
      const batchValue = value || {};
      for(const batchKey in batchValue) {
        if(batchValue[batchKey] === undefined) {
          delete mirror[batchKey];
        } else {
          mirror[batchKey] = batchValue[batchKey];
        }
      }
      return;
    }
    if(!Object.prototype.hasOwnProperty.call(payload, 'key')) {
      proxy.mirrors[name] = value;
      return;
    }
    const mirror = proxy.mirrors[name] ?? (proxy.mirrors[name] = {});
    setDeepProperty(mirror, key, value, true);
  };
}

export function createProcessMirrorTaskMap(proxy) {
  const reconcileObjectURLMirror = (payload) => {
    if(!payload.key) {
      reconcileObjectURLMirrorSnapshot(proxy.mirrors[payload.name], payload.value, payload.name === 'thumbs' ? 2 : 1);
      return false;
    }
    reconcileObjectURLMirrorValue(proxy.mirrors[payload.name], payload.key, payload.value);
    return false;
  };

  return {
    stickerThumbs: reconcileObjectURLMirror,
    thumbs: reconcileObjectURLMirror,
    avatars: (payload) => {
      // * snapshot mirror from worker (e.g. second tab connect): merge string URLs
      // * without overwriting in-flight tab promises, and forget removed URLs.
      if(!payload.key) {
        const next = payload.value || {};
        const current = proxy.mirrors.avatars;
        for(const peerId in current) {
          const saved = current[peerId];
          const nextSaved = next[peerId];
          for(const size in saved) {
            const existing = saved[size];
            if(typeof existing === 'string' && (!nextSaved || nextSaved[size] !== existing)) {
              forgetLoadedURL(existing);
              if(!nextSaved || !(size in nextSaved)) {
                delete saved[size];
                delete proxy.avatarPhotoIds[peerId]?.[size];
              }
            }
          }
          if(!Object.keys(saved).length) {
            delete current[peerId];
            delete proxy.avatarPhotoIds[peerId];
          }
        }
        for(const peerId in next) {
          const saved = current[peerId] || (current[peerId] = {});
          for(const size in next[peerId]) {
            if(!(saved[size] instanceof Promise)) {
              saved[size] = next[peerId][size];
            }
          }
        }
        return false;
      }
      // * deletions must prune emptied per-peer containers, and must not
      // * create a container for a peer this tab never cached
      if(payload.key && payload.value === undefined) {
        deleteObjectURLMirrorValue(proxy.mirrors.avatars, payload.key);
        deleteObjectURLMirrorValue(proxy.avatarPhotoIds, payload.key);
        return false;
      }
    },
    messages: (payload) => {
      const messagesMirror = proxy.mirrors.messages ?? (proxy.mirrors.messages = {});
      const groupedMessages = proxy.mirrors.groupedMessages ?? (proxy.mirrors.groupedMessages = {});
      const globalStorageKey = typeof proxy.getGlobalHistoryMessagesStorage === 'function' ?
        proxy.getGlobalHistoryMessagesStorage() :
        `${NULL_PEER_ID}_history`;

      const updateGroupedMessage = (mid, message, previousMessage) => {
        const groupedId = message ? message.grouped_id : previousMessage?.grouped_id;
        if(!groupedId) {
          return;
        }
        const map = groupedMessages[groupedId] ?? (groupedMessages[groupedId] = new Map());
        if(!message) {
          map.delete(mid);
          if(!map.size) {
            delete groupedMessages[groupedId];
          }
        } else {
          map.set(message.mid ?? mid, message);
        }
      };

      const applyMessageEntry = (deepKey, message) => {
        const [storageKey, midStr] = splitDeepPath(deepKey);
        const mid = +midStr;
        const previousMessage = messagesMirror[storageKey]?.[midStr];
        updateGroupedMessage(mid, message, previousMessage);
        const syncGlobal = storageKey.endsWith('_history') &&
          storageKey !== globalStorageKey &&
          isLegacyMessageId(mid);
        if(message === undefined) {
          if(messagesMirror[storageKey]) {
            delete messagesMirror[storageKey][midStr];
          }
          if(syncGlobal && !isEphemeralMessage(previousMessage) && messagesMirror[globalStorageKey]) {
            delete messagesMirror[globalStorageKey][midStr];
          }
        } else {
          (messagesMirror[storageKey] ?? (messagesMirror[storageKey] = {}))[midStr] = message;
          if(syncGlobal && !isEphemeralMessage(message)) {
            (messagesMirror[globalStorageKey] ?? (messagesMirror[globalStorageKey] = {}))[midStr] = message;
          }
        }
      };

      if(payload.batch) {
        const batchValue = payload.value || {};
        for(const batchKey in batchValue) {
          applyMessageEntry(batchKey, batchValue[batchKey]);
        }
        return false;
      }

      if(!Object.prototype.hasOwnProperty.call(payload, 'key')) { // * mirroring all messages at once
        const snapshot = payload.value || {};
        for(const storageKey in snapshot) {
          const storageMessages = snapshot[storageKey];
          for(const midStr in storageMessages) {
            updateGroupedMessage(+midStr, storageMessages[midStr], undefined);
          }
        }
        return;
      }

      applyMessageEntry(payload.key, payload.value);
      return false;
    },
    state: (payload) => {
      if(payload.key) {
        setAppStateSilent(payload.key, payload.value);
        rootScope.dispatchEventSingle('app_state_cache_update', payload.key);
      } else {
        console.error(payload);
      }
    },
    peers: (payload) => {
      if(payload.key) {
        const peerId = payload.key.toPeerId();
        reconcilePeer(peerId, payload.value);
        rootScope.dispatchEventSingle('peer_cache_update', peerId);
      } else {
        reconcilePeers(payload.value);
        rootScope.dispatchEventSingle('peer_cache_update');
      }
    },
    dialogs: (payload) => {
      const notifySettingsChanged = (prev, next) => {
        const prevNs = prev?.notify_settings;
        const nextNs = next?.notify_settings;
        return prevNs?.mute_until !== nextNs?.mute_until || prevNs?.silent !== nextNs?.silent;
      };
      if(payload.batch) {
        const batchValue = payload.value || {};
        for(const batchKey in batchValue) {
          const prev = proxy.mirrors.dialogs[batchKey];
          const next = batchValue[batchKey];
          if(notifySettingsChanged(prev, next)) {
            proxy.invalidatePeerLocalMutedCache(payload.accountNumber, batchKey.toPeerId());
          }
        }
        reconcileDialogs(batchValue);
      } else if(payload.key) {
        const prev = proxy.mirrors.dialogs[payload.key];
        if(notifySettingsChanged(prev, payload.value)) {
          proxy.invalidatePeerLocalMutedCache(payload.accountNumber, payload.key.toPeerId());
        }
        reconcileDialog(payload.key.toPeerId(), payload.value);
      } else {
        proxy.invalidatePeerLocalMutedCache(payload.accountNumber);
        reconcileDialogs(payload.value || {});
      }
    },
    dialogLists: (payload) => {
      if(payload.batch) {
        const batchValue = payload.value || {};
        for(const fullKey in batchValue) {
          const {kind, key} = parseDialogListKey(fullKey);
          if(kind === 'topics') {
            proxy.invalidateForumTopicCacheByTopicKey(payload.accountNumber, key);
          }
          reconcileDialogList(kind, key, batchValue[fullKey]);
        }
      } else if(payload.key) {
        const {kind, key} = parseDialogListKey(payload.key);
        if(kind === 'topics') {
          proxy.invalidateForumTopicCacheByTopicKey(payload.accountNumber, key);
        }
        reconcileDialogList(kind, key, payload.value);
      } else {
        proxy.invalidateForumTopicCache(payload.accountNumber);
        reconcileDialogLists(payload.value || {});
      }
    },
    communityFull: (payload) => {
      proxy.invalidateFolderUnreadCountCache(payload.accountNumber);
      proxy.invalidatePeerLocalMutedCache(payload.accountNumber);
      if(payload.key) {
        reconcileCommunityFull(payload.key.toChatId(), payload.value);
      } else {
        reconcileCommunityFulls(payload.value);
      }
    },
    communityDialogs: (payload) => {
      proxy.invalidateFolderUnreadCountCache(payload.accountNumber);
      proxy.invalidatePeerLocalMutedCache(payload.accountNumber);
      if(payload.key) {
        reconcileCommunityDialog(payload.key.toChatId(), payload.value);
      } else {
        reconcileCommunityDialogs(payload.value);
      }
    },
    communityPeerLinkRequests: (payload) => {
      if(payload.key) {
        reconcileCommunityPeerLinkRequestsState(payload.key.toChatId(), payload.value);
      } else {
        reconcileCommunityPeerLinkRequests(payload.value);
      }
    },
    historyStorage: (payload) => {
      if(!payload.key) { // * mirroring all history storages at once
        for(const key in payload.value) {
          const historyStorage = payload.value[key];
          const [, setHistoryStorage] = _useHistoryStorage(key);
          if(historyStorage.searchHistorySerialized) {
            setHistoryStorage('searchHistory', SlicedArray.fromJSON(historyStorage.searchHistorySerialized));
            delete historyStorage.searchHistorySerialized;
          } else {
            setHistoryStorage('history', SlicedArray.fromJSON(historyStorage.historySerialized));
            delete historyStorage.historySerialized;
          }
          setHistoryStorage(historyStorage);
        }
        return false;
      }
      const splittedKey = splitDeepPath(payload.key);
      const [historyStorageKey, property, smth1, smth2] = splittedKey;
      const [historyStorage, setHistoryStorage] = _useHistoryStorage(historyStorageKey);
      if(property === 'delete') {
        proxy.clearHistoryStorage(historyStorageKey, [historyStorage, setHistoryStorage], true);
      } else if(property === 'key') {
        _changeHistoryStorageKey(historyStorageKey, payload.value);
        setHistoryStorage('key', payload.value);
      } else if(property === 'slices') {
        // @ts-ignore
        (historyStorage.searchHistory || historyStorage.history).slices[+smth1][smth2](...payload.value);
      } else if(property === 'history' || property === 'searchHistory') {
        let slicedArray = historyStorage.searchHistory || historyStorage.history;
        if(!slicedArray) {
          slicedArray = property === 'searchHistory' ? createHistoryStorageSearchSlicedArray() : new SlicedArray();
          setHistoryStorage(property, slicedArray);
        }
        // @ts-ignore
        slicedArray[smth1](...payload.value);
      } else {
        setHistoryStorage(property, payload.value);
      }
      return false;
    }
  };
}

export const mirrorMethods = {
  clearHistoryStorage(historyStorageKey, value, shouldDelete) {
    const [historyStorage, setHistoryStorage] = value;
    const slicedArray = historyStorage.searchHistory || historyStorage.history;
    slicedArray.slices.splice(0, Infinity);
    const slice = slicedArray.constructSlice();
    slicedArray.slices.unshift(slice);
    shouldDelete && _deleteHistoryStorage(historyStorageKey);
    setHistoryStorage({
      count: null,
      _maxId: undefined,
      maxOutId: undefined,
      replyMarkup: undefined,
      readMaxId: undefined,
      readOutboxMaxId: undefined,
      triedToReadMaxId: undefined
    });
  },

  async getMirror(name) {
    const mirror = this.mirrors[name];
    return mirror;
  },

  addSharedObjectURLUpdateListener(listener) {
    this.sharedObjectURLUpdateListeners.add(listener);
    return () => this.sharedObjectURLUpdateListeners.delete(listener);
  },

  getAllTabStates() {
    return [...this.allTabStates];
  },

  getCacheContext(media, thumbSize = THUMB_TYPE_FULL, key = getThumbKey(media)) {
    const context = this.mirrors.thumbs[key]?.[thumbSize] || generateEmptyThumb(thumbSize);
    if(isObjectURL(context.url)) {
      touchSharedObjectURL(context.url);
    }
    return context;
  },

  getStickerCachedThumb(docId, toneIndex) {
    const key = getStickerThumbKey(docId, toneIndex);
    const thumb = this.mirrors.stickerThumbs[key];
    if(isObjectURL(thumb?.url)) {
      touchSharedObjectURL(thumb.url);
    }
    return thumb;
  },

  async invalidateThumbURL(media, thumbSize = THUMB_TYPE_FULL, failedUrl, options = {}) {
    if(failedUrl) {
      forgetLoadedURL(failedUrl);
    }
    if(media) {
      const key = getThumbKey(media);
      const current = this.mirrors.thumbs[key]?.[thumbSize];
      if(current && (!failedUrl || current.url === failedUrl)) {
        reconcileObjectURLMirrorValue(this.mirrors.thumbs, joinDeepPath(key, thumbSize), undefined);
      }
      if(typeof rootScope.managers?.apiFileManager?.invalidateMediaURL === 'function') {
        await rootScope.managers.apiFileManager.invalidateMediaURL({
          media,
          thumb: thumbSize ? {type: thumbSize} : undefined,
          expectedUrl: failedUrl,
          ...options
        });
      }
    }
  },

  getAvailableReactions() {
    return this.mirrors.availableReactions || (this.mirrors.availableReactions = rootScope.managers.appReactionsManager.getAvailableReactions());
  },

  getReaction(reaction) {
    return callbackify(this.getAvailableReactions(), (availableReactions) => {
      return availableReactions.find((availableReaction) => availableReaction.reaction === reaction);
    });
  },

  getMessageFromStorage(key, mid) {
    // * use global storage instead
    if(key.endsWith('history') && isLegacyMessageId(mid)) {
      key = this.getGlobalHistoryMessagesStorage();
    }
    const cache = this.mirrors.messages[key];
    return cache?.[mid];
  },

  getGroupsFirstMessage(message) {
    if(!message?.grouped_id) {
      return message;
    }
    const storage = this.mirrors.groupedMessages[message.grouped_id];
    let minMid = Number.MAX_SAFE_INTEGER;
    for(const [, msg] of storage) {
      if(msg.mid < minMid) {
        minMid = msg.mid;
      }
    }
    return storage.get(minMid);
  },

  getMidsByGroupedId(groupedId, sort = 'asc') {
    return getObjectKeysAndSort(this.mirrors.groupedMessages[groupedId], sort);
  },

  getMessagesByGroupedId(groupedId) {
    const mids = this.getMidsByGroupedId(groupedId, 'asc');
    const storage = this.mirrors.groupedMessages[groupedId];
    return mids.map((mid) => storage.get(mid));
  },

  getHistoryMessagesStorage(peerId) {
    return `${peerId}_history`;
  },

  getLogsMessagesStorage(peerId) {
    return `${peerId}_logs`;
  },

  getGlobalHistoryMessagesStorage() {
    return this.getHistoryMessagesStorage(NULL_PEER_ID);
  },

  getMessageById(messageId) {
    if(isLegacyMessageId(messageId)) {
      return this.getMessageFromStorage(this.getGlobalHistoryMessagesStorage(), messageId);
    }
  },

  getMessageByPeer(peerId, messageId) {
    if(!peerId) {
      return this.getMessageById(messageId);
    }
    return (
      this.getMessageFromStorage(this.getHistoryMessagesStorage(peerId), messageId) ||
      this.getMessageFromStorage(this.getLogsMessagesStorage(peerId), messageId)
    );
  },

  getPeerForAccount(peerId, accountNumber) {
    const managers = createProxiedManagersForAccount(accountNumber);
    return managers.appPeersManager.getPeer(peerId);
  },

  getPeer(peerId) {
    return this.mirrors.peers[peerId] ?? getStoredPeer(peerId);
  },

  getDialog(peerId) {
    return this.mirrors.dialogs[peerId] ?? getStoredDialog(peerId);
  },

  getState() {
    return this.mirrors.state;
  },

  getUser(userId) {
    return this.getPeer(userId.toPeerId(false));
  },

  getChat(chatId) {
    return this.getPeer(chatId.toPeerId(true));
  },

  getCommunityFull(communityId) {
    return this.mirrors.communityFull[communityId];
  },

  getCommunityDialog(communityId) {
    return this.mirrors.communityDialogs[communityId];
  },

  getCommunityPeerLinkRequests(communityId) {
    return this.mirrors.communityPeerLinkRequests[communityId];
  },

  isChannel(peerId) {
    const peer = this.getPeer(peerId);
    return !!(peer && (peer._ === 'channel' || peer._ === 'channelForbidden'));
  },

  isMegagroup(peerId) {
    const peer = this.getPeer(peerId);
    return !!peer?.pFlags?.megagroup;
  },

  isBroadcast(peerId) {
    return this.isChannel(peerId) && !this.isMegagroup(peerId);
  },

  isBroadcastGroup(peerId) {
    const peer = this.getPeer(peerId);
    return !!peer?.pFlags?.gigagroup;
  },

  isBot(peerId) {
    const peer = this.getPeer(peerId);
    return !!(peer?._ === 'user' && peer?.pFlags?.bot);
  },

  isAnyGroup(peerId) {
    const peer = this.getPeer(peerId);
    return !!(peer && peer._ !== 'user' && peer._ !== 'community' && peer._ !== 'communityForbidden' && !this.isBroadcast(peerId));
  },

  canManageDirectMessages(peerId) {
    let chat = this.getPeer(peerId);
    if(chat?._ !== 'channel') {
      return false;
    }
    if(chat.pFlags?.monoforum && chat.linked_monoforum_id) {
      const linkedPeerId = chat.linked_monoforum_id.toPeerId(true);
      if(!Object.prototype.hasOwnProperty.call(this.mirrors?.peers || {}, linkedPeerId)) {
        return undefined;
      }
      chat = this.getPeer(linkedPeerId);
    }
    if(chat?._ !== 'channel') {
      return false;
    }
    return !!chat.admin_rights?.pFlags?.manage_direct_messages;
  },

  isAnonymousSending(peerId) {
    const isUserPeer = typeof peerId?.isUser === 'function' ? peerId.isUser() : peerId > 0;
    if(isUserPeer) {
      return false;
    }
    const chat = this.getPeer(peerId);
    if(!chat) {
      return undefined;
    }
    return chat.admin_rights?.pFlags?.anonymous;
  },

  isForum(peerId) {
    const peer = this.getPeer(peerId);
    return !!peer?.pFlags?.forum;
  },

  isBotforum(peerId) {
    const peer = this.getPeer(peerId);
    return !!peer?.pFlags?.bot_forum_view;
  },

  isMonoforum(peerId) {
    const peer = this.getPeer(peerId);
    return !!(peer?._ === 'channel' && peer?.pFlags?.monoforum);
  },

  canManageBotforumTopics(peerId) {
    const peer = this.getPeer(peerId);
    return !!peer?.pFlags?.bot_forum_can_manage_topics;
  },

  isAvatarCached(peerId, size) {
    const saved = this.mirrors.avatars[peerId];
    if(size === undefined) {
      return !!saved;
    }
    return !!(saved && saved[size] && !(saved[size] instanceof Promise));
  },

  deleteMirroredAvatarEntry(peerId, size) {
    const saved = this.mirrors.avatars[peerId];
    if(saved && size in saved) {
      delete saved[size];
      if(!Object.keys(saved).length) {
        delete this.mirrors.avatars[peerId];
      }
    }
    const photoIds = this.avatarPhotoIds[peerId];
    if(photoIds && size in photoIds) {
      delete photoIds[size];
      if(!Object.keys(photoIds).length) {
        delete this.avatarPhotoIds[peerId];
      }
    }
  },

  async invalidateAvatar(peerId, size, failedUrl, options = {}) {
    if(failedUrl) {
      forgetLoadedURL(failedUrl);
    }
    const saved = this.mirrors.avatars[peerId];
    if(saved && size in saved) {
      const current = saved[size];
      if(!failedUrl || current === failedUrl || !(current instanceof Promise)) {
        this.deleteMirroredAvatarEntry(peerId, size);
      }
    }
    if(typeof rootScope.managers?.appAvatarsManager?.invalidateAvatar === 'function') {
      await rootScope.managers.appAvatarsManager.invalidateAvatar(peerId, size, failedUrl, options);
    }
  },

  loadAvatar(peerId, photo, size, accountNumber) {
    if(accountNumber && accountNumber !== getCurrentAccount()) {
      const managers = createProxiedManagersForAccount(accountNumber);
      return managers.appAvatarsManager.loadAvatar(peerId, photo, size);
    }
    const photoId = photo?.photo_id;
    let saved = this.mirrors.avatars[peerId] ?? (this.mirrors.avatars[peerId] = {});
    const cachedPhotoId = this.avatarPhotoIds[peerId]?.[size];
    if(saved[size]) {
      if(photoId !== undefined && cachedPhotoId !== undefined && cachedPhotoId !== photoId) {
        if(typeof saved[size] === 'string') {
          forgetLoadedURL(saved[size]);
        }
        this.deleteMirroredAvatarEntry(peerId, size);
        saved = this.mirrors.avatars[peerId] || (this.mirrors.avatars[peerId] = {});
      } else {
        if(typeof saved[size] === 'string' && isObjectURL(saved[size])) {
          touchSharedObjectURL(saved[size]);
        }
        return saved[size];
      }
    }
    if(photoId !== undefined) {
      const photoIds = this.avatarPhotoIds[peerId] || (this.avatarPhotoIds[peerId] = {});
      photoIds[size] = photoId;
    }
    const promise = saved[size] = rootScope.managers.appAvatarsManager.loadAvatar(peerId, photo, size);
    // Never leave a failed or empty resolution cached in the tab mirror —
    // allow immediate retry on transient failures, stale photo_id, or invalidated requests.
    // (Successful loads overwrite this entry with the URL via the 'mirror' message.)
    const cleanupIfSame = () => {
      if(this.mirrors.avatars[peerId]?.[size] === promise) {
        this.deleteMirroredAvatarEntry(peerId, size);
      }
    };
    Promise.resolve(promise).then((url) => {
      if(!url) {
        cleanupIfSame();
      }
    }, cleanupIfSame);
    return promise;
  }
};
