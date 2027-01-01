import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import noop from '@helpers/noop';
import {REPLIES_HIDDEN_CHANNEL_ID, REPLIES_PEER_ID} from '@appManagers/constants';
import getDialogIndex from '@appManagers/utils/dialogs/getDialogIndex';
import hasRights from '@appManagers/utils/chats/hasRights';
import isObject from '@helpers/object/isObject';
import LruCache from '@helpers/lruCache';
import {clearAccountKeyedMap} from '@lib/apiManagerProxy/shared';

export const FULL_PEERS_MIRROR_MAX_ENTRIES = 250;

function computeUserStatusForSort(status) {
  if(status) {
    const expires = status._ === 'userStatusOnline' ?
      status.expires :
      (status._ === 'userStatusOffline' ? status.was_online : 0);
    if(expires) {
      return expires;
    }
    switch(status._) {
      case 'userStatusRecently':
        return 3;
      case 'userStatusLastWeek':
        return 2;
      case 'userStatusLastMonth':
        return 1;
    }
  }
  return 0;
}

function getIsUserPeer(peerId) {
  return typeof peerId.isUser === 'function' ? peerId.isUser() : peerId > 0;
}

function resolveUserContact(proxy, payload, peerId, peers) {
  const user = peers?.[peerId];
  if(user) {
    if(user.pFlags?.contact) {
      return Promise.resolve(true);
    }
    if(user.pFlags?.self || user.pFlags?.bot || user.pFlags?.deleted || user.pFlags?.support) {
      return Promise.resolve(false);
    }
  }
  return proxy.getPeerIsContactCached(payload, peerId);
}

export const cacheAndBatchingMethods = {
  primeFolderUnreadCountCache(accountNumber, folder) {
    if(!folder || folder.id === undefined) {
      this.invalidateFolderUnreadCountCache(accountNumber);
      return;
    }
    const filterId = folder.id;
    const accountKey = accountNumber ?? '';
    const key0 = `${accountKey}:${filterId}:0`;
    const key1 = `${accountKey}:${filterId}:1`;
    this.folderUnreadCountCache?.delete(key1);
    this.inFlightFolderUnread?.delete(key0);
    this.inFlightFolderUnread?.delete(key1);
    if(
      folder.unreadPeerIds instanceof Set &&
      folder.unreadUnmutedPeerIds instanceof Set &&
      folder.unreadMentionsPeerIds instanceof Set
    ) {
      this.folderUnreadCountCache ??= new Map();
      this.folderUnreadCountCache.set(key0, {
        unreadUnmutedCount: folder.unreadUnmutedPeerIds.size,
        unreadCount: folder.unreadPeerIds.size,
        unreadMentionsCount: folder.unreadMentionsPeerIds.size
      });
      return;
    }
    this.invalidateFolderUnreadCountCache(accountNumber, filterId);
  },

  invalidateFolderUnreadCountCache(accountNumber, filterId) {
    this.folderUnreadCacheGeneration = (this.folderUnreadCacheGeneration || 0) + 1;
    const clearMap = (map) => {
      if(!map || !map.size) {
        return;
      }
      if(accountNumber === undefined) {
        map.clear();
        return;
      }
      const prefix = `${accountNumber}:`;
      if(filterId !== undefined) {
        map.delete(`${prefix}${filterId}:0`);
        map.delete(`${prefix}${filterId}:1`);
        return;
      }
      for(const key of map.keys()) {
        if(key.startsWith(prefix)) {
          map.delete(key);
        }
      }
    };
    clearMap(this.folderUnreadCountCache);
    clearMap(this.inFlightFolderUnread);
  },

  invalidatePeerLocalMutedCache(accountNumber, peerId) {
    this.peerLocalMutedCacheGeneration = (this.peerLocalMutedCacheGeneration || 0) + 1;
    clearAccountKeyedMap(this.peerLocalMutedCache, accountNumber, peerId);
    clearAccountKeyedMap(this.pendingPeerLocalMuted, accountNumber, peerId);
  },

  invalidateForumTopicCacheByTopicKey(accountNumber, topicKey) {
    if(!topicKey) {
      this.invalidateForumTopicCache(accountNumber);
      return;
    }
    const sep = topicKey.indexOf('_');
    if(sep === -1) {
      this.invalidateForumTopicCache(accountNumber);
      return;
    }
    const peerId = topicKey.slice(0, sep);
    const topicId = topicKey.slice(sep + 1);
    this.invalidateForumTopicCache(accountNumber, peerId, topicId);
  },

  invalidateForumTopicCache(accountNumber, peerId, topicId) {
    this.forumTopicCacheGeneration = (this.forumTopicCacheGeneration || 0) + 1;
    clearAccountKeyedMap(this.forumTopicCache, accountNumber, peerId, topicId);
    clearAccountKeyedMap(this.pendingForumTopics, accountNumber, peerId, topicId);
  },

  invalidatePeerStoriesSegmentsCache(accountNumber, peerId) {
    this.peerStoriesSegmentsCacheGeneration = (this.peerStoriesSegmentsCacheGeneration || 0) + 1;
    clearAccountKeyedMap(this.peerStoriesSegmentsCache, accountNumber, peerId);
    clearAccountKeyedMap(this.pendingPeerStoriesSegments, accountNumber, peerId);
  },

  invalidatePeerIsContactCache(accountNumber, peerId) {
    this.peerIsContactCacheGeneration = (this.peerIsContactCacheGeneration || 0) + 1;
    clearAccountKeyedMap(this.peerIsContactCache, accountNumber, peerId);
    clearAccountKeyedMap(this.pendingPeerIsContact, accountNumber, peerId);
  },

  setMirroredFullPeer(peerId, value) {
    if(!this.mirrors?.fullPeers) {
      return;
    }
    this.fullPeersLru ??= new LruCache({
      maxSize: FULL_PEERS_MIRROR_MAX_ENTRIES,
      onEvict: (evictedKey) => {
        if(this.mirrors?.fullPeers) {
          delete this.mirrors.fullPeers[evictedKey];
        }
      }
    });
    const key = String(peerId);
    this.mirrors.fullPeers[peerId] = value;
    this.fullPeersLru.set(key, true);
  },

  invalidateCachedFullPeerRpc(accountNumber, peerId) {
    this.fullPeerRpcCacheGeneration = (this.fullPeerRpcCacheGeneration || 0) + 1;
    clearAccountKeyedMap(this.fullPeerRpcCache, accountNumber, peerId);
    const isCurrentAccount = accountNumber === undefined || accountNumber === getCurrentAccount();
    if(isCurrentAccount && this.mirrors?.fullPeers) {
      if(peerId === undefined) {
        this.fullPeersLru?.clear();
        for(const key of Object.keys(this.mirrors.fullPeers)) {
          delete this.mirrors.fullPeers[key];
        }
      } else {
        this.fullPeersLru?.delete(String(peerId));
        delete this.mirrors.fullPeers[peerId];
      }
    }
  },

  dedupeInFlightRpc(cacheKey, payload) {
    this.pendingInFlightRpcs ??= new Map();
    const pending = this.pendingInFlightRpcs.get(cacheKey);
    if(pending) {
      return pending;
    }
    const promise = MTProtoMessagePort.prototype.invoke.call(this, 'manager', payload, false).finally(() => {
      if(this.pendingInFlightRpcs.get(cacheKey) === promise) {
        this.pendingInFlightRpcs.delete(cacheKey);
      }
    });
    this.pendingInFlightRpcs.set(cacheKey, promise);
    return promise;
  },

  getTtlCachedRpc(payload, {cacheProp, pendingProp, generationProp, cacheKey, ttlMs}) {
    const cache = this[cacheProp] ??= new Map();
    const pendingMap = this[pendingProp] ??= new Map();
    const now = Date.now();
    const cached = cache.get(cacheKey);
    if(cached && cached.expiresAt > now) {
      return Promise.resolve(cached.value);
    }
    const pending = pendingMap.get(cacheKey);
    if(pending) {
      return pending;
    }
    const generation = this[generationProp] || 0;
    const promise = MTProtoMessagePort.prototype.invoke.call(this, 'manager', payload, false).then((result) => {
      if((this[generationProp] || 0) === generation) {
        cache.set(cacheKey, {
          value: result,
          expiresAt: Date.now() + ttlMs
        });
      }
      return result;
    }).finally(() => {
      if(pendingMap.get(cacheKey) === promise) {
        pendingMap.delete(cacheKey);
      }
    });
    pendingMap.set(cacheKey, promise);
    return promise;
  },

  getPeerStoriesSegmentsCached(payload) {
    const peerId = payload.args?.[0];
    if(peerId === undefined || peerId === null) {
      return MTProtoMessagePort.prototype.invoke.call(this, 'manager', payload, false);
    }
    const accountKey = payload.accountNumber ?? '';
    return this.getTtlCachedRpc(payload, {
      cacheProp: 'peerStoriesSegmentsCache',
      pendingProp: 'pendingPeerStoriesSegments',
      generationProp: 'peerStoriesSegmentsCacheGeneration',
      cacheKey: `${accountKey}:${peerId}:`,
      ttlMs: 15000
    });
  },

  getPeerIsContactCached(payload, peerId) {
    const accountKey = payload.accountNumber ?? '';
    return this.getTtlCachedRpc(payload, {
      cacheProp: 'peerIsContactCache',
      pendingProp: 'pendingPeerIsContact',
      generationProp: 'peerIsContactCacheGeneration',
      cacheKey: `${accountKey}:${peerId}:`,
      ttlMs: 15000
    });
  },

  getCachedFullPeerRpc(payload, peerId) {
    const mirroredFull = this.getCachedFullPeer?.(peerId);
    if(mirroredFull) {
      return Promise.resolve(mirroredFull);
    }
    const accountKey = payload.accountNumber ?? '';
    const cacheKey = `${accountKey}:${peerId}:`;
    this.fullPeerRpcCache ??= new Map();
    const now = Date.now();
    const cached = this.fullPeerRpcCache.get(cacheKey);
    if(cached && cached.expiresAt > now) {
      return Promise.resolve(cached.value);
    }
    const generation = this.fullPeerRpcCacheGeneration || 0;
    const isCurrentAccount = !payload.accountNumber || payload.accountNumber === getCurrentAccount();
    return this.dedupeInFlightRpc(`cachedFull:${cacheKey}`, payload).then((result) => {
      if(result && (this.fullPeerRpcCacheGeneration || 0) === generation) {
        this.fullPeerRpcCache.set(cacheKey, {
          value: result,
          expiresAt: Date.now() + 15000
        });
        if(isCurrentAccount && this.mirrors?.fullPeers) {
          this.setMirroredFullPeer(peerId, result);
        }
      }
      return result;
    });
  },

  tryResolveCachedManagerCall(payload) {
    const {name, method, args, accountNumber} = payload;
    const isCurrentAccount = !accountNumber || accountNumber === getCurrentAccount();
    if(!isCurrentAccount) {
      return undefined;
    }
    const peers = this.mirrors?.peers;
    if(name === 'appPeersManager') {
      const peerId = args?.[0];
      if(peerId === undefined || peerId === null) {
        return undefined;
      }
      const isUserPeer = getIsUserPeer(peerId);
      if(method === 'isContact') {
        if(!isUserPeer) {
          return Promise.resolve(false);
        }
        return resolveUserContact(this, payload, peerId, peers);
      }
      if(
        method === 'isForum' ||
        method === 'isBroadcast' ||
        method === 'isBroadcastGroup' ||
        method === 'isMonoforum' ||
        method === 'isChannel' ||
        method === 'isMegagroup' ||
        method === 'canManageDirectMessages' ||
        method === 'isAnyGroup'
      ) {
        if(isUserPeer) {
          return Promise.resolve(false);
        }
      } else if(method === 'isBotforum' || method === 'isBot' || method === 'canManageBotforumTopics') {
        if(!isUserPeer) {
          return Promise.resolve(false);
        }
      }
      if(peers && Object.prototype.hasOwnProperty.call(peers, peerId)) {
        const peer = peers[peerId];
        if(peer === undefined) {
          return undefined;
        }
        switch(method) {
          case 'getPeer':
            return Promise.resolve(peer);
          case 'isForum':
            return Promise.resolve(this.isForum(peerId));
          case 'isBotforum':
            return Promise.resolve(this.isBotforum(peerId));
          case 'isMonoforum':
            return Promise.resolve(this.isMonoforum(peerId));
          case 'isBroadcast':
            return Promise.resolve(this.isBroadcast(peerId));
          case 'isBroadcastGroup':
            return Promise.resolve(this.isBroadcastGroup(peerId));
          case 'isChannel':
            return Promise.resolve(this.isChannel(peerId));
          case 'isMegagroup':
            return Promise.resolve(this.isMegagroup(peerId));
          case 'isBot':
            return Promise.resolve(this.isBot(peerId));
          case 'isAnyGroup':
            return Promise.resolve(this.isAnyGroup(peerId));
          case 'canManageBotforumTopics':
            return Promise.resolve(this.canManageBotforumTopics(peerId));
          case 'canManageDirectMessages': {
            const res = this.canManageDirectMessages(peerId);
            return res !== undefined ? Promise.resolve(res) : undefined;
          }
        }
      }
      return undefined;
    }
    if(name === 'appChatsManager') {
      const chatId = args?.[0];
      if(chatId === undefined || chatId === null || typeof chatId.toPeerId !== 'function') {
        return undefined;
      }
      const peerId = chatId.toPeerId(true);
      if(!peers || !Object.prototype.hasOwnProperty.call(peers, peerId)) {
        return undefined;
      }
      const chat = peers[peerId];
      if(!chat) {
        return undefined;
      }
      switch(method) {
        case 'getChat':
          return Promise.resolve(chat);
        case 'getStarsAmount':
          return Promise.resolve(chat._ === 'channel' ? (!chat.admin_rights && +chat.send_paid_messages_stars || undefined) : undefined);
        case 'isForum':
          return Promise.resolve(this.isForum(peerId));
        case 'isMonoforum':
          return Promise.resolve(this.isMonoforum(peerId));
        case 'isBroadcast':
          return Promise.resolve(this.isBroadcast(peerId));
        case 'isBroadcastGroup':
          return Promise.resolve(this.isBroadcastGroup(peerId));
        case 'isChannel':
          return Promise.resolve(this.isChannel(peerId));
        case 'isMegagroup':
          return Promise.resolve(this.isMegagroup(peerId));
        case 'hasRights':
          return Promise.resolve(hasRights(chat, args[1], args[2], args[3]));
      }
      return undefined;
    }
    if(name === 'appUsersManager') {
      if(method === 'getUser') {
        const userId = args?.[0];
        if(isObject(userId)) {
          return Promise.resolve(userId);
        }
        if(userId === undefined || userId === null || typeof userId.toPeerId !== 'function') {
          return undefined;
        }
        const peerId = userId.toPeerId(false);
        if(peers && Object.prototype.hasOwnProperty.call(peers, peerId) && peers[peerId] !== undefined) {
          return Promise.resolve(peers[peerId]);
        }
        return undefined;
      }
      if(method === 'getUserStatusForSort') {
        const statusOrId = args?.[0];
        if(isObject(statusOrId)) {
          return Promise.resolve(computeUserStatusForSort(statusOrId));
        }
        if(statusOrId === undefined || statusOrId === null) {
          return undefined;
        }
        const peerId = typeof statusOrId.toPeerId === 'function' ? statusOrId.toPeerId(false) : statusOrId;
        if(peers && Object.prototype.hasOwnProperty.call(peers, peerId) && peers[peerId] !== undefined) {
          return Promise.resolve(computeUserStatusForSort(peers[peerId]?.status));
        }
        return undefined;
      }
      if(method === 'getUserStatus') {
        const userId = args?.[0];
        if(userId === undefined || userId === null) {
          return undefined;
        }
        const peerId = typeof userId.toPeerId === 'function' ? userId.toPeerId(false) : userId;
        if(peers && Object.prototype.hasOwnProperty.call(peers, peerId) && peers[peerId] !== undefined) {
          const user = peers[peerId];
          const isRegular = !!(user && !user.pFlags?.bot && !user.pFlags?.deleted && !user.pFlags?.support);
          return Promise.resolve(isRegular && !user.pFlags?.self ? user.status : undefined);
        }
        return undefined;
      }
      if(method === 'isContact') {
        const userId = args?.[0];
        if(userId === undefined || userId === null) {
          return undefined;
        }
        const peerId = typeof userId.toPeerId === 'function' ? userId.toPeerId(false) : userId;
        return resolveUserContact(this, payload, peerId, peers);
      }
      return undefined;
    }
    if(name === 'appMessagesManager') {
      if(method === 'isAnonymousSending') {
        const peerId = args?.[0];
        if(peerId === undefined || peerId === null) {
          return undefined;
        }
        const isUserPeer = getIsUserPeer(peerId);
        if(isUserPeer) {
          return Promise.resolve(false);
        }
        if(peers && Object.prototype.hasOwnProperty.call(peers, peerId)) {
          return Promise.resolve(this.isAnonymousSending(peerId));
        }
        return undefined;
      }
      if(method === 'getMessageByPeer') {
        const [peerId, mid] = args || [];
        if(peerId !== undefined && mid !== undefined && typeof this.getMessageByPeer === 'function') {
          const cached = this.getMessageByPeer(peerId, mid);
          if(cached) {
            return Promise.resolve(cached);
          }
        }
        return undefined;
      }
      if(method === 'getMessageWithCommentReplies') {
        const message = args?.[0];
        if(!message) {
          return Promise.resolve(undefined);
        }
        if(message.peerId === REPLIES_PEER_ID) {
          return Promise.resolve(message);
        }
        if(!message.grouped_id) {
          const replies = message.replies;
          const valid = !!(
            replies &&
            replies.pFlags?.comments &&
            replies.channel_id?.toChatId?.() !== REPLIES_HIDDEN_CHANNEL_ID
          );
          return Promise.resolve(valid ? message : undefined);
        }
        return undefined;
      }
      return undefined;
    }
    if(name === 'appProfileManager') {
      const accountKey = accountNumber ?? '';
      if(method === 'getCachedFullChat') {
        const chatId = args?.[0];
        if(chatId !== undefined && chatId !== null && typeof chatId.toPeerId === 'function') {
          return this.getCachedFullPeerRpc(payload, chatId.toPeerId(true));
        }
        return undefined;
      }
      if(method === 'getCachedFullUser') {
        const userId = args?.[0];
        if(userId !== undefined && userId !== null && typeof userId.toPeerId === 'function') {
          return this.getCachedFullPeerRpc(payload, userId.toPeerId(false));
        }
        return undefined;
      }
      if(method === 'getProfileByPeerId') {
        const [peerId, overwrite] = args || [];
        if(peerId !== undefined && peerId !== null) {
          const generation = this.fullPeerRpcCacheGeneration || 0;
          return this.dedupeInFlightRpc(`profile:${accountKey}:${peerId}:${overwrite ? 1 : 0}`, payload).then((result) => {
            if(result && (this.fullPeerRpcCacheGeneration || 0) === generation && this.mirrors?.fullPeers) {
              this.setMirroredFullPeer(peerId, result);
            }
            return result;
          });
        }
        return undefined;
      }
      if(method === 'getPeerSettings') {
        const peerId = args?.[0];
        if(peerId !== undefined && peerId !== null) {
          return this.dedupeInFlightRpc(`peerSettings:${accountKey}:${peerId}`, payload);
        }
        return undefined;
      }
      return undefined;
    }
    if(name === 'appDraftsManager' && method === 'getDraft') {
      const [peerId, threadId] = args || [];
      if(peerId !== undefined && peerId !== null) {
        const accountKey = accountNumber ?? '';
        return this.dedupeInFlightRpc(`draft:${accountKey}:${peerId}:${threadId ?? ''}`, payload);
      }
      return undefined;
    }
    if(name === 'appStoriesManager' && method === 'getPeerStoriesSegments') {
      return this.getPeerStoriesSegmentsCached(payload);
    }
    if(name === 'dialogsStorage') {
      if(method === 'getAnyDialog') {
        const [peerId, threadId] = args || [];
        if(peerId === undefined || peerId === null) {
          return undefined;
        }
        if(threadId !== undefined && threadId !== null && threadId !== false && threadId !== 0) {
          const topic = this.getForumTopic?.(peerId, threadId);
          if(topic) {
            return Promise.resolve(topic);
          }
          return undefined;
        }
        const dialog = this.getDialog?.(peerId);
        if(dialog) {
          return Promise.resolve(dialog);
        }
        return undefined;
      }
      if(method === 'getDialogIndex') {
        const [peerOrDialog, indexKey, topicOrSavedId] = args || [];
        if(isObject(peerOrDialog)) {
          return Promise.resolve(getDialogIndex(peerOrDialog, indexKey));
        }
        if(topicOrSavedId !== undefined) {
          const topic = this.getForumTopic?.(peerOrDialog, topicOrSavedId);
          if(topic) {
            return Promise.resolve(getDialogIndex(topic, indexKey));
          }
          return undefined;
        }
        const dialog = this.getDialog?.(peerOrDialog);
        if(dialog) {
          return Promise.resolve(getDialogIndex(dialog, indexKey));
        }
        return undefined;
      }
      if(method === 'getPinnedOrders') {
        const folderId = args?.[0];
        const orders = this.mirrors?.state?.pinnedOrders?.[folderId];
        if(Array.isArray(orders)) {
          return Promise.resolve(orders.slice());
        }
        return undefined;
      }
      if(method === 'canManageTopic') {
        const forumTopic = args?.[0];
        if(!forumTopic) {
          return Promise.resolve(false);
        }
        if(forumTopic.pFlags?.my) {
          return Promise.resolve(true);
        }
        const peerId = forumTopic.peerId;
        if(peerId === undefined || peerId === null) {
          return undefined;
        }
        if(peers && Object.prototype.hasOwnProperty.call(peers, peerId)) {
          if(this.isBotforum(peerId)) {
            return Promise.resolve(true);
          }
          const isUserPeer = typeof peerId.isUser === 'function' ? peerId.isUser() : peerId > 0;
          if(isUserPeer) {
            return Promise.resolve(false);
          }
          const chat = peers[peerId];
          if(!chat) {
            return undefined;
          }
          return Promise.resolve(chat.admin_rights ? hasRights(chat, 'manage_topics') : false);
        }
        return undefined;
      }
    }
    if(name === 'appEmojiManager' && method === 'getCustomEmojiDocument') {
      const docId = args?.[0];
      if(docId === undefined || docId === null) {
        return undefined;
      }
      this.customEmojiDocCache ??= new Map();
      const key = String(docId);
      if(this.customEmojiDocCache.has(key)) {
        return Promise.resolve(this.customEmojiDocCache.get(key));
      }
      const accountKey = accountNumber ?? '';
      return this.dedupeInFlightRpc(`customEmojiDoc:${accountKey}:${key}`, payload).then((doc) => {
        if(doc) {
          this.customEmojiDocCache.set(key, doc);
        }
        return doc;
      });
    }
    if(name === 'appEmojiManager' && method === 'getCachedCustomEmojiDocuments') {
      const docIds = args?.[0];
      if(!Array.isArray(docIds)) {
        return undefined;
      }
      if(!docIds.length) {
        return Promise.resolve([]);
      }
      this.customEmojiDocCache ??= new Map();
      let allHit = true;
      const cachedDocs = new Array(docIds.length);
      for(let i = 0; i < docIds.length; ++i) {
        const key = String(docIds[i]);
        if(!this.customEmojiDocCache.has(key)) {
          allHit = false;
          break;
        }
        cachedDocs[i] = this.customEmojiDocCache.get(key);
      }
      if(allHit) {
        return Promise.resolve(cachedDocs);
      }
      return MTProtoMessagePort.prototype.invoke.call(this, 'manager', payload, false).then((docs) => {
        if(Array.isArray(docs)) {
          for(let i = 0; i < docIds.length; ++i) {
            if(docs[i]) {
              this.customEmojiDocCache.set(String(docIds[i]), docs[i]);
            }
          }
        }
        return docs;
      });
    }
    return undefined;
  },

  getPeerLocalMutedCached(payload) {
    const options = payload.args?.[0] || {};
    const peerId = options.peerId;
    if(peerId === undefined || peerId === null) {
      return MTProtoMessagePort.prototype.invoke.call(this, 'manager', payload, false);
    }
    const accountKey = payload.accountNumber ?? '';
    const threadId = options.threadId ?? '';
    const respectType = options.respectType !== false ? 1 : 0;
    const cacheKey = `${accountKey}:${peerId}:${threadId}:${respectType}`;
    this.peerLocalMutedCache ??= new Map();
    this.pendingPeerLocalMuted ??= new Map();
    const now = Date.now();
    const cached = this.peerLocalMutedCache.get(cacheKey);
    if(cached && cached.expiresAt > now) {
      return Promise.resolve(cached.value);
    }
    const pending = this.pendingPeerLocalMuted.get(cacheKey);
    if(pending) {
      return pending;
    }
    const generation = this.peerLocalMutedCacheGeneration || 0;
    const promise = MTProtoMessagePort.prototype.invoke.call(this, 'manager', payload, false).then((result) => {
      if((this.peerLocalMutedCacheGeneration || 0) === generation) {
        this.peerLocalMutedCache.set(cacheKey, {
          value: result,
          expiresAt: Date.now() + 30000
        });
      }
      return result;
    }).finally(() => {
      if(this.pendingPeerLocalMuted.get(cacheKey) === promise) {
        this.pendingPeerLocalMuted.delete(cacheKey);
      }
    });
    this.pendingPeerLocalMuted.set(cacheKey, promise);
    return promise;
  },

  getForumTopicCached(payload) {
    const peerId = payload.args?.[0];
    const topicId = payload.args?.[1];
    if(peerId === undefined || topicId === undefined) {
      return MTProtoMessagePort.prototype.invoke.call(this, 'manager', payload, false);
    }
    const isCurrentAccount = !payload.accountNumber || payload.accountNumber === getCurrentAccount();
    if(isCurrentAccount) {
      const mirrored = this.getForumTopic?.(peerId, topicId);
      if(mirrored) {
        return Promise.resolve(mirrored);
      }
    }
    const accountKey = payload.accountNumber ?? '';
    const cacheKey = `${accountKey}:${peerId}:${topicId}`;
    this.forumTopicCache ??= new Map();
    this.pendingForumTopics ??= new Map();
    const now = Date.now();
    const cached = this.forumTopicCache.get(cacheKey);
    if(cached && cached.expiresAt > now) {
      return Promise.resolve(cached.value);
    }
    const pending = this.pendingForumTopics.get(cacheKey);
    if(pending) {
      return pending;
    }
    const generation = this.forumTopicCacheGeneration || 0;
    const promise = MTProtoMessagePort.prototype.invoke.call(this, 'manager', payload, false).then((result) => {
      if((this.forumTopicCacheGeneration || 0) === generation) {
        this.forumTopicCache.set(cacheKey, {
          value: result,
          expiresAt: Date.now() + (result ? 10000 : 500)
        });
      }
      return result;
    }).finally(() => {
      if(this.pendingForumTopics.get(cacheKey) === promise) {
        this.pendingForumTopics.delete(cacheKey);
      }
    });
    this.pendingForumTopics.set(cacheKey, promise);
    return promise;
  },

  getFolderUnreadCountBatched(payload) {
    const accountNumber = payload.accountNumber;
    const filterId = payload.args?.[0];
    const excludeCollapsed = !!payload.args?.[1];
    const accountKey = accountNumber ?? '';
    const cacheKey = `${accountKey}:${filterId}:${excludeCollapsed ? 1 : 0}`;
    this.folderUnreadCountCache ??= new Map();
    this.pendingFolderUnreadBatches ??= new Map();
    this.inFlightFolderUnread ??= new Map();
    if(this.folderUnreadCountCache.has(cacheKey)) {
      return Promise.resolve(this.folderUnreadCountCache.get(cacheKey));
    }
    const inFlight = this.inFlightFolderUnread.get(cacheKey);
    if(inFlight) {
      return inFlight;
    }
    let batch = this.pendingFolderUnreadBatches.get(accountKey);
    if(!batch) {
      batch = {
        accountNumber,
        entries: new Map(),
        scheduled: false
      };
      this.pendingFolderUnreadBatches.set(accountKey, batch);
    }
    let entry = batch.entries.get(cacheKey);
    if(!entry) {
      entry = {
        cacheKey,
        filterId,
        excludeCollapsed,
        waiters: []
      };
      batch.entries.set(cacheKey, entry);
    }
    const promise = new Promise((resolve, reject) => {
      entry.waiters.push({resolve, reject});
    });
    if(!batch.scheduled) {
      batch.scheduled = true;
      queueMicrotask(() => this.flushFolderUnreadCountBatch(accountKey));
    }
    return promise;
  },

  flushFolderUnreadCountBatch(accountKey) {
    const batch = this.pendingFolderUnreadBatches.get(accountKey);
    if(!batch) {
      return;
    }
    this.pendingFolderUnreadBatches.delete(accountKey);
    const entries = Array.from(batch.entries.values());
    if(!entries.length) {
      return;
    }
    this.inFlightFolderUnread ??= new Map();
    const generation = this.folderUnreadCacheGeneration;
    const settleEntry = (entry, result, err) => {
      if(err !== undefined) {
        for(const waiter of entry.waiters) {
          waiter.reject(err);
        }
        return;
      }
      if(this.folderUnreadCacheGeneration === generation && result !== undefined) {
        this.folderUnreadCountCache.set(entry.cacheKey, result);
      }
      for(const waiter of entry.waiters) {
        waiter.resolve(result);
      }
    };
    if(entries.length === 1) {
      const entry = entries[0];
      const reqPromise = MTProtoMessagePort.prototype.invoke.call(this, 'manager', {
        name: 'dialogsStorage',
        method: 'getFolderUnreadCount',
        args: [entry.filterId, entry.excludeCollapsed],
        accountNumber: batch.accountNumber
      }, false);
      this.inFlightFolderUnread.set(entry.cacheKey, reqPromise);
      reqPromise.then((result) => {
        if(this.inFlightFolderUnread.get(entry.cacheKey) === reqPromise) {
          this.inFlightFolderUnread.delete(entry.cacheKey);
        }
        settleEntry(entry, result);
      }, (err) => {
        if(this.inFlightFolderUnread.get(entry.cacheKey) === reqPromise) {
          this.inFlightFolderUnread.delete(entry.cacheKey);
        }
        settleEntry(entry, undefined, err);
      });
      return;
    }
    const requests = entries.map((entry) => [entry.filterId, entry.excludeCollapsed]);
    const batchPromise = MTProtoMessagePort.prototype.invoke.call(this, 'manager', {
      name: 'dialogsStorage',
      method: 'getFoldersUnreadCounts',
      args: [requests],
      accountNumber: batch.accountNumber
    }, false);
    entries.forEach((entry, i) => {
      const entryPromise = batchPromise.then((results) => results?.[i]);
      this.inFlightFolderUnread.set(entry.cacheKey, entryPromise);
      entryPromise.catch(noop);
    });
    batchPromise.then((results) => {
      for(let i = 0; i < entries.length; ++i) {
        const entry = entries[i];
        this.inFlightFolderUnread.delete(entry.cacheKey);
        settleEntry(entry, results?.[i]);
      }
    }, () => {
      // Graceful fallback to individual calls if worker doesn't support batch method
      for(const entry of entries) {
        this.inFlightFolderUnread.delete(entry.cacheKey);
        MTProtoMessagePort.prototype.invoke.call(this, 'manager', {
          name: 'dialogsStorage',
          method: 'getFolderUnreadCount',
          args: [entry.filterId, entry.excludeCollapsed],
          accountNumber: batch.accountNumber
        }, false).then((result) => {
          settleEntry(entry, result);
        }, (err) => {
          settleEntry(entry, undefined, err);
        });
      }
    });
  }
};
