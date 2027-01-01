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
import getObjectKeysAndSort from '@helpers/object/getObjectKeysAndSort';
import deepEqual from '@helpers/object/deepEqual';
import reconcileValue, {reconcileValueWithStatus} from '@helpers/object/reconcileValue';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import {createProxiedManagersForAccount} from '@lib/getProxiedManagers';
import {parseDialogListKey} from '@lib/apiManagerProxy/shared';
import SlicedArray from '@helpers/slicedArray';
import createHistoryStorage, {createHistoryStorageSearchSlicedArray} from '@appManagers/utils/messages/createHistoryStorage';
import {
  deleteObjectURLMirrorValue,
  reconcileObjectURLMirrorSnapshot,
  reconcileObjectURLMirrorValue
} from '@lib/apiManagerProxyUtils';

const DIALOG_LIST_KINDS = ['topics', 'saved', 'monoforum'];

function isPlainRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function applyReconciledRecord(bucket, key, value) {
  const current = bucket[key];
  if(value === undefined) {
    if(current === undefined) return false;
    delete bucket[key];
    return true;
  }
  const {changed, value: reconciled} = reconcileValueWithStatus(current, value);
  if(!changed) return false;
  bucket[key] = reconciled;
  return true;
}

function applyStateValue(current, next) {
  if(Array.isArray(current) && Array.isArray(next)) {
    current.splice(0, current.length, ...structuredClone(next));
    return current;
  }
  if(isPlainRecord(current) && isPlainRecord(next)) {
    Object.keys(current).forEach((key) => {
      if(!(key in next)) {
        delete current[key];
      }
    });
    Object.entries(next).forEach(([key, value]) => {
      current[key] = applyStateValue(current[key], value);
    });
    return current;
  }
  return structuredClone(next);
}

function applyCommunityEntry(map, key, value) {
  if(value === undefined) {
    if(!(key in map)) return false;
    delete map[key];
    return true;
  }
  if(deepEqual(map[key], value)) return false;
  map[key] = reconcileValue(map[key], value);
  return true;
}

function applyCommunityMap(map, value) {
  const next = value || {};
  if(deepEqual(map, next)) return false;
  for(const key of Object.keys(map)) {
    if(!(key in next)) delete map[key];
  }
  for(const [key, item] of Object.entries(next)) {
    map[key] = reconcileValue(map[key], item);
  }
  return true;
}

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
      const messagesMirror = proxy.mirrors.messages;
      const groupedMessages = proxy.mirrors.groupedMessages;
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
        proxy.applyStateKey(payload.key, payload.value);
        rootScope.dispatchEventSingle('app_state_cache_update', payload.key);
      } else {
        console.error(payload);
      }
      return false;
    },
    peers: (payload) => {
      if(payload.key) {
        const peerId = payload.key.toPeerId();
        proxy.reconcilePeer(peerId, payload.value);
        rootScope.dispatchEventSingle('peer_cache_update', peerId);
      } else {
        proxy.reconcilePeers(payload.value || {});
        rootScope.dispatchEventSingle('peer_cache_update');
      }
      return false;
    },
    fullPeers: (payload) => {
      if(payload.key) {
        const peerId = Number(payload.key);
        if(payload.value === undefined) {
          if(proxy.mirrors?.fullPeers) {
            delete proxy.mirrors.fullPeers[peerId];
          }
        } else {
          proxy.setMirroredFullPeer(peerId, payload.value);
        }
      } else {
        proxy.mirrors.fullPeers = {};
        const snapshot = payload.value || {};
        for(const key in snapshot) {
          proxy.setMirroredFullPeer(Number(key), snapshot[key]);
        }
      }
      return false;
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
        proxy.reconcileDialogs(batchValue);
      } else if(payload.key) {
        const prev = proxy.mirrors.dialogs[payload.key];
        if(notifySettingsChanged(prev, payload.value)) {
          proxy.invalidatePeerLocalMutedCache(payload.accountNumber, payload.key.toPeerId());
        }
        proxy.reconcileDialog(payload.key.toPeerId(), payload.value);
      } else {
        proxy.invalidatePeerLocalMutedCache(payload.accountNumber);
        proxy.reconcileDialogs(payload.value || {});
      }
      return false;
    },
    dialogLists: (payload) => {
      if(payload.batch) {
        const batchValue = payload.value || {};
        for(const fullKey in batchValue) {
          const {kind, key} = parseDialogListKey(fullKey);
          if(kind === 'topics') {
            proxy.invalidateForumTopicCacheByTopicKey(payload.accountNumber, key);
          }
          proxy.reconcileDialogList(kind, key, batchValue[fullKey]);
        }
      } else if(payload.key) {
        const {kind, key} = parseDialogListKey(payload.key);
        if(kind === 'topics') {
          proxy.invalidateForumTopicCacheByTopicKey(payload.accountNumber, key);
        }
        proxy.reconcileDialogList(kind, key, payload.value);
      } else {
        proxy.invalidateForumTopicCache(payload.accountNumber);
        proxy.reconcileDialogLists(payload.value || {});
      }
      return false;
    },
    communityFull: (payload) => {
      proxy.invalidateFolderUnreadCountCache(payload.accountNumber);
      proxy.invalidatePeerLocalMutedCache(payload.accountNumber);
      const map = proxy.mirrors.communityFull;
      const changed = payload.key ?
        applyCommunityEntry(map, payload.key.toChatId(), payload.value) :
        applyCommunityMap(map, payload.value);
      if(changed) {
        proxy.emitMirror('communityFull', {key: payload.key});
      }
      return false;
    },
    communityDialogs: (payload) => {
      proxy.invalidateFolderUnreadCountCache(payload.accountNumber);
      proxy.invalidatePeerLocalMutedCache(payload.accountNumber);
      const map = proxy.mirrors.communityDialogs;
      const changed = payload.key ?
        applyCommunityEntry(map, payload.key.toChatId(), payload.value) :
        applyCommunityMap(map, payload.value);
      if(changed) {
        proxy.emitMirror('communityDialogs', {key: payload.key});
      }
      return false;
    },
    communityPeerLinkRequests: (payload) => {
      const map = proxy.mirrors.communityPeerLinkRequests;
      const changed = payload.key ?
        applyCommunityEntry(map, payload.key.toChatId(), payload.value) :
        applyCommunityMap(map, payload.value);
      if(changed) {
        proxy.emitMirror('communityPeerLinkRequests', {key: payload.key});
      }
      return false;
    },
    historyStorage: (payload) => {
      if(!payload.key) { // * mirroring all history storages at once
        for(const key in payload.value) {
          const incoming = payload.value[key];
          const historyStorage = proxy.getOrCreateHistoryStorage(key);
          if(incoming.searchHistorySerialized) {
            historyStorage.searchHistory = SlicedArray.fromJSON(incoming.searchHistorySerialized);
            delete incoming.searchHistorySerialized;
          } else if(incoming.historySerialized) {
            historyStorage.history = SlicedArray.fromJSON(incoming.historySerialized);
            delete incoming.historySerialized;
          }
          delete incoming.maxId;
          for(const [prop, val] of Object.entries(incoming)) {
            if(val === undefined) delete historyStorage[prop];
            else historyStorage[prop] = val;
          }
          proxy.emitMirror('historyStorage', {type: 'patch', key, patch: incoming});
        }
        return false;
      }
      const splittedKey = splitDeepPath(payload.key);
      const [historyStorageKey, property, smth1, smth2] = splittedKey;
      const historyStorage = proxy.getOrCreateHistoryStorage(historyStorageKey);
      if(property === 'delete') {
        proxy.clearHistoryStorage(historyStorageKey, true);
      } else if(property === 'key') {
        const nextKey = payload.value;
        proxy.mirrors.historyStorages[nextKey] = historyStorage;
        delete proxy.mirrors.historyStorages[historyStorageKey];
        historyStorage.key = nextKey;
        proxy.emitMirror('historyStorage', {type: 'rename', key: historyStorageKey, newKey: nextKey});
      } else if(property === 'slices') {
        // @ts-ignore
        (historyStorage.searchHistory || historyStorage.history).slices[+smth1][smth2](...payload.value);
      } else if(property === 'history' || property === 'searchHistory') {
        let slicedArray = historyStorage.searchHistory || historyStorage.history;
        if(!slicedArray) {
          slicedArray = property === 'searchHistory' ? createHistoryStorageSearchSlicedArray() : new SlicedArray();
          historyStorage[property] = slicedArray;
          proxy.emitMirror('historyStorage', {type: 'set', key: historyStorageKey, path: [property], value: slicedArray});
        }
        // @ts-ignore
        slicedArray[smth1](...payload.value);
      } else {
        if(payload.value === undefined) delete historyStorage[property];
        else historyStorage[property] = payload.value;
        proxy.emitMirror('historyStorage', {type: 'set', key: historyStorageKey, path: [property], value: payload.value});
      }
      return false;
    }
  };
}

export const mirrorMethods = {
  subscribeMirror(name, listener) {
    if(this.mirrorHub) {
      return this.mirrorHub.subscribe(name, listener);
    }
    let set = this.mirrorListeners.get(name);
    if(!set) {
      set = new Set();
      this.mirrorListeners.set(name, set);
    }
    set.add(listener);
    return () => {
      set.delete(listener);
    };
  },

  emitMirror(name, event) {
    if(this.mirrorHub) {
      this.mirrorHub.emit(name, event);
      return;
    }
    const set = this.mirrorListeners.get(name);
    if(!set || !set.size) {
      return;
    }
    for(const listener of set) {
      listener(event);
    }
  },

  applyStateKey(key, value) {
    const state = this.mirrors.state;
    const path = splitDeepPath(key);
    let target = state;
    let createdIntermediate = false;
    for(const segment of path.slice(0, -1)) {
      if(!isPlainRecord(target[segment]) && !Array.isArray(target[segment])) {
        target[segment] = {};
        createdIntermediate = true;
      }
      target = target[segment];
    }
    const lastKey = path.at(-1);
    const hadKey = !createdIntermediate && Object.prototype.hasOwnProperty.call(target, lastKey);
    if(hadKey && deepEqual(target[lastKey], value)) {
      return false;
    }
    target[lastKey] = applyStateValue(target[lastKey], value);
    this.emitMirror('state', {paths: [path]});
    if(path[0] === 'appConfig') {
      this.setAppConfig(this.mirrors.state.appConfig);
    } else if(path[0] === 'config') {
      this.setConfig(this.mirrors.state.config);
    }
    return true;
  },

  applyStateSnapshot(snapshot) {
    const state = this.mirrors.state;
    if(!isPlainRecord(snapshot)) {
      return false;
    }
    const changedPaths = [];
    for(const key of Object.keys(snapshot)) {
      const hadKey = Object.prototype.hasOwnProperty.call(state, key);
      if(hadKey && deepEqual(state[key], snapshot[key])) {
        continue;
      }
      state[key] = applyStateValue(state[key], snapshot[key]);
      changedPaths.push([key]);
    }
    if(changedPaths.length) {
      this.emitMirror('state', {paths: changedPaths});
      if('appConfig' in snapshot) {
        this.setAppConfig(this.mirrors.state.appConfig);
      }
      if('config' in snapshot) {
        this.setConfig(this.mirrors.state.config);
      }
      return true;
    }
    return false;
  },

  reconcilePeer(peerId, peer) {
    if(!applyReconciledRecord(this.mirrors.peers, peerId, peer)) {
      return false;
    }
    this.emitMirror('peers', {peerId});
    return true;
  },

  reconcilePeers(nextPeers) {
    if(!nextPeers) {
      return false;
    }
    const peerIds = [];
    for(const [peerId, peer] of Object.entries(nextPeers)) {
      if(applyReconciledRecord(this.mirrors.peers, peerId, peer)) {
        peerIds.push(peerId);
      }
    }
    if(!peerIds.length) {
      return false;
    }
    this.emitMirror('peers', {peerIds, peerIdsSet: new Set(peerIds)});
    return true;
  },

  reconcileDialog(peerId, dialog) {
    if(!applyReconciledRecord(this.mirrors.dialogs, peerId, dialog)) {
      return false;
    }
    this.emitMirror('dialogs', {peerId});
    return true;
  },

  reconcileDialogs(nextDialogs) {
    if(!nextDialogs) {
      return false;
    }
    const peerIds = [];
    for(const [peerId, dialog] of Object.entries(nextDialogs)) {
      if(applyReconciledRecord(this.mirrors.dialogs, peerId, dialog)) {
        peerIds.push(peerId);
      }
    }
    if(!peerIds.length) {
      return false;
    }
    this.emitMirror('dialogs', {peerIds, peerIdsSet: new Set(peerIds)});
    return true;
  },

  reconcileDialogList(kind, key, dialog) {
    const bucket = this.mirrors.dialogLists[kind];
    if(!bucket) {
      return false;
    }
    const prev = bucket[key];
    const prevOwner = kind === 'topics' ? prev?.peerId : (kind === 'monoforum' ? prev?.parentPeerId : undefined);
    if(!applyReconciledRecord(bucket, key, dialog)) {
      return false;
    }
    this.emitMirror('dialogLists', {key, kind, prevOwner, nextItem: bucket[key]});
    return true;
  },

  reconcileDialogLists(next) {
    let changed = false;
    const updates = [];
    for(const kind of DIALOG_LIST_KINDS) {
      const bucket = next?.[kind];
      if(!bucket) continue;
      const current = this.mirrors.dialogLists[kind];
      for(const key of new Set([...Object.keys(current), ...Object.keys(bucket)])) {
        const prev = current[key];
        const prevOwner = kind === 'topics' ? prev?.peerId : (kind === 'monoforum' ? prev?.parentPeerId : undefined);
        if(applyReconciledRecord(current, key, bucket[key])) {
          changed = true;
          updates.push({key, kind, prevOwner, nextItem: current[key]});
        }
      }
    }
    if(!changed) {
      return false;
    }
    this.emitMirror('dialogLists', {
      kinds: DIALOG_LIST_KINDS.filter((kind) => next?.[kind]),
      updates
    });
    return true;
  },

  getOrCreateHistoryStorage(historyStorageKey) {
    return this.mirrors.historyStorages[historyStorageKey] ||
      (this.mirrors.historyStorages[historyStorageKey] = createHistoryStorage(historyStorageKey));
  },

  clearHistoryStorage(historyStorageKey, shouldDelete) {
    const historyStorage = this.mirrors.historyStorages?.[historyStorageKey];
    if(!historyStorage) {
      return;
    }
    const slicedArray = historyStorage.searchHistory || historyStorage.history;
    if(slicedArray) {
      slicedArray.slices.splice(0, Infinity);
      const slice = slicedArray.constructSlice();
      slicedArray.slices.unshift(slice);
    }
    if(shouldDelete) {
      delete this.mirrors.historyStorages[historyStorageKey];
    }
    const resetPatch = {
      count: null,
      _maxId: undefined,
      maxOutId: undefined,
      replyMarkup: undefined,
      readMaxId: undefined,
      readOutboxMaxId: undefined,
      triedToReadMaxId: undefined
    };
    for(const [k, v] of Object.entries(resetPatch)) {
      if(v === undefined) delete historyStorage[k];
      else historyStorage[k] = v;
    }
    this.emitMirror('historyStorage', {
      type: 'clear',
      key: historyStorageKey,
      shouldDelete: !!shouldDelete,
      patch: resetPatch
    });
  },

  clearAllHistoryStorages() {
    if(!this.mirrors.historyStorages) {
      return;
    }
    for(const key of Object.keys(this.mirrors.historyStorages)) {
      this.clearHistoryStorage(key, false);
    }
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
    return this.mirrors.peers[peerId];
  },

  getDialog(peerId) {
    return this.mirrors.dialogs[peerId];
  },

  getForumTopic(peerId, id) {
    return this.mirrors.dialogLists?.topics?.[`${peerId}_${id}`];
  },

  getCachedFullPeer(peerId) {
    return this.mirrors.fullPeers?.[peerId];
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

  getCachedAvatarURL(peerId, photo, size) {
    const url = this.mirrors.avatars[peerId]?.[size];
    if(typeof url !== 'string' || !url) {
      return;
    }
    const cachedPhotoId = this.avatarPhotoIds[peerId]?.[size];
    if(photo.photo_id !== undefined && cachedPhotoId !== undefined && cachedPhotoId !== photo.photo_id) {
      return;
    }
    return url;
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
