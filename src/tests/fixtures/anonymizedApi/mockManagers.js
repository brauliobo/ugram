import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE} from '@appManagers/constants';
import {dialogsStore as defaultDialogsStore} from '@stores/dialogs';
import {peersStore as defaultPeersStore} from '@stores/peers';
import {ANONYMIZED_DATASET, createSampleDocumentBlobs} from './dataset';

function normalizePeerId(value) {
  return Number(value);
}

function normalizeChatId(id) {
  return Math.abs(Number(id));
}

function matchesText(haystack, query) {
  if(!query) return true;
  return String(haystack || '').toLowerCase().includes(String(query).toLowerCase());
}

function getPeerDisplayName(peer) {
  if(!peer) return '';
  if(peer._ === 'user') {
    return [peer.first_name, peer.last_name].filter(Boolean).join(' ');
  }
  return peer.title || '';
}

function matchesInputFilter(message, inputFilter) {
  if(!inputFilter || inputFilter._ === 'inputMessagesFilterEmpty') return true;
  const doc = message.media?.document;
  const mime = doc?.mime_type || '';
  switch(inputFilter._) {
    case 'inputMessagesFilterDocument':
      return !!doc && !mime.startsWith('audio/') && !mime.startsWith('image/');
    case 'inputMessagesFilterPhotos':
    case 'inputMessagesFilterPhotoVideo':
      return !!doc && mime.startsWith('image/');
    case 'inputMessagesFilterMusic':
      return !!doc && mime.startsWith('audio/');
    case 'inputMessagesFilterUrl':
      return (message.entities || []).some((e) => e._ === 'messageEntityUrl');
    default:
      return true;
  }
}

function buildIndexes(dataset) {
  const usersById = new Map();
  const chatsById = new Map();
  const peersById = new Map();

  if(dataset.SELF_USER) {
    usersById.set(dataset.SELF_USER.id, dataset.SELF_USER);
    peersById.set(dataset.SELF_USER.id, dataset.SELF_USER);
  }
  for(const user of (dataset.USERS || [])) {
    usersById.set(user.id, user);
    peersById.set(user.id, user);
  }
  for(const chat of [...(dataset.CHATS || []), ...(dataset.ARCHIVED_CHATS || [])]) {
    chatsById.set(chat.id, chat);
    peersById.set(-chat.id, chat);
  }

  const dialogsByPeer = new Map();
  for(const dialog of (dataset.DIALOGS || [])) {
    dialogsByPeer.set(normalizePeerId(dialog.peerId), dialog);
  }

  const topicsByPeer = new Map();
  for(const [peerId, topics] of Object.entries(dataset.FORUM_TOPICS_BY_PEER || {})) {
    topicsByPeer.set(normalizePeerId(peerId), topics);
  }

  const messagesByPeer = new Map();
  for(const [peerId, messages] of Object.entries(dataset.MESSAGES_BY_PEER || {})) {
    messagesByPeer.set(normalizePeerId(peerId), messages);
  }

  return {
    usersById,
    chatsById,
    peersById,
    dialogsByPeer,
    topicsByPeer,
    messagesByPeer
  };
}

export function seedStores(dataset = ANONYMIZED_DATASET, options = {}) {
  const targetPeersStore = options.peersStore || defaultPeersStore;
  const targetDialogsStore = options.dialogsStore || defaultDialogsStore;
  const {peersById, dialogsByPeer, topicsByPeer} = buildIndexes(dataset);

  const peersRecord = {};
  for(const [peerId, peer] of peersById.entries()) {
    peersRecord[peerId] = peer;
  }
  targetPeersStore.reconcilePeers(peersRecord);

  const dialogsRecord = {};
  for(const [peerId, dialog] of dialogsByPeer.entries()) {
    dialogsRecord[peerId] = dialog;
  }
  targetDialogsStore.reconcileDialogs(dialogsRecord);

  for(const [peerId, topics] of topicsByPeer.entries()) {
    for(const topic of topics) {
      targetDialogsStore.reconcileDialogList('topics', `${peerId}_${topic.id}`, topic);
    }
  }

  targetDialogsStore.setFolderLoaded(FOLDER_ID_ALL, true);
  targetDialogsStore.setFolderLoaded(FOLDER_ID_ARCHIVE, true);

  return {
    peersStore: targetPeersStore,
    dialogsStore: targetDialogsStore
  };
}

export function createAnonymizedManagers(dataset = ANONYMIZED_DATASET) {
  const {
    usersById,
    chatsById,
    peersById,
    dialogsByPeer,
    topicsByPeer,
    messagesByPeer
  } = buildIndexes(dataset);

  const muteOverrides = new Map();
  let sampleBlobs;
  const getSampleBlobs = () => {
    if(!sampleBlobs) {
      sampleBlobs = createSampleDocumentBlobs();
    }
    return sampleBlobs;
  };

  const getPeer = (peerId) => peersById.get(normalizePeerId(peerId));
  const getChat = (chatId) => chatsById.get(normalizeChatId(chatId));
  const getUser = (userId) => usersById.get(normalizePeerId(userId));

  const isPeerMuted = (peerId) => {
    const id = normalizePeerId(peerId);
    if(muteOverrides.has(id)) return muteOverrides.get(id);
    const dialog = dialogsByPeer.get(id);
    return (dialog?.notify_settings?.mute_until || 0) > 0;
  };

  const filterDialogs = ({filterId = FOLDER_ID_ALL, query = '', offsetIndex = 0, limit = 100} = {}) => {
    let list = Array.from(dialogsByPeer.values());
    if(filterId === FOLDER_ID_ALL || filterId === FOLDER_ID_ARCHIVE) {
      list = list.filter((d) => (d.folder_id ?? FOLDER_ID_ALL) === filterId);
    } else {
      const indexKey = `index_${filterId}`;
      list = list.filter((d) => d[indexKey] !== undefined);
    }

    if(query) {
      list = list.filter((d) => {
        const peer = getPeer(d.peerId);
        return matchesText(getPeerDisplayName(peer), query) || matchesText(peer?.username, query);
      });
    }

    const indexKey = filterId === FOLDER_ID_ARCHIVE ? 'index_1' : `index_${filterId}`;
    list.sort((a, b) => (b[indexKey] || b.index_0 || 0) - (a[indexKey] || a.index_0 || 0));

    if(offsetIndex) {
      list = list.filter((d) => (d[indexKey] || d.index_0 || 0) < offsetIndex);
    }

    const sliced = limit ? list.slice(0, limit) : list;
    return {
      dialogs: sliced,
      count: list.length,
      isEnd: sliced.length === list.length
    };
  };

  const searchMessages = ({
    peerId,
    query = '',
    inputFilter,
    fromPeerId,
    threadId,
    limit = 50,
    offsetId = 0
  } = {}) => {
    let pool = [];
    if(peerId !== undefined && peerId !== null) {
      pool = [...(messagesByPeer.get(normalizePeerId(peerId)) || [])];
    } else {
      for(const list of messagesByPeer.values()) {
        pool.push(...list);
      }
    }

    if(threadId !== undefined && threadId !== null) {
      const targetTopicId = Number(threadId);
      pool = pool.filter((m) => Number(m.reply_to?.reply_to_top_id) === targetTopicId);
    }
    if(fromPeerId !== undefined && fromPeerId !== null) {
      const targetFromId = normalizePeerId(fromPeerId);
      pool = pool.filter((m) => normalizePeerId(m.fromId) === targetFromId);
    }
    if(query) {
      pool = pool.filter((m) => (
        matchesText(m.message, query) ||
        matchesText(m.media?.document?.file_name, query)
      ));
    }
    if(inputFilter) {
      pool = pool.filter((m) => matchesInputFilter(m, inputFilter));
    }

    pool.sort((a, b) => b.id - a.id);
    if(offsetId) {
      pool = pool.filter((m) => m.id < offsetId);
    }

    const history = limit ? pool.slice(0, limit) : pool;
    return {
      count: pool.length,
      history,
      messages: history,
      isEnd: {top: true, bottom: true}
    };
  };

  const dialogsStorage = {
    async getDialogs(options = {}) {
      return filterDialogs(options);
    },
    async getCachedDialogs() {
      return Array.from(dialogsByPeer.values());
    },
    async getDialogOnly(peerId) {
      return dialogsByPeer.get(normalizePeerId(peerId));
    },
    async getDialog(peerId) {
      return [dialogsByPeer.get(normalizePeerId(peerId))];
    },
    async getAnyDialog(peerId, threadId) {
      if(threadId !== undefined) {
        const topics = topicsByPeer.get(normalizePeerId(peerId)) || [];
        return topics.find((t) => t.id === Number(threadId));
      }
      return dialogsByPeer.get(normalizePeerId(peerId));
    },
    async getForumTopics(peerId, _offsetDate = 0, _offsetId = 0, _offsetTopic = 0, limit = 100) {
      const topics = [...(topicsByPeer.get(normalizePeerId(peerId)) || [])];
      topics.sort((a, b) => (b.index_0 || b.date || 0) - (a.index_0 || a.date || 0));
      const sliced = limit ? topics.slice(0, limit) : topics;
      return {
        dialogs: sliced,
        topics: sliced,
        count: topics.length,
        isEnd: sliced.length === topics.length
      };
    },
    async getForumTopic(peerId, topicId) {
      const topics = topicsByPeer.get(normalizePeerId(peerId)) || [];
      return topics.find((t) => t.id === Number(topicId));
    },
    async getFolderUnreadCount(filterId = FOLDER_ID_ALL) {
      const {dialogs} = filterDialogs({filterId, limit: 0});
      let unreadCount = 0;
      let unreadUnmutedCount = 0;
      for(const dialog of dialogs) {
        const count = dialog.unread_count || 0;
        unreadCount += count;
        if(!isPeerMuted(dialog.peerId)) {
          unreadUnmutedCount += count;
        }
      }
      return {unreadCount, unreadUnmutedCount};
    },
    async searchFolderDialogs(query, filterId = FOLDER_ID_ALL) {
      return filterDialogs({filterId, query}).dialogs;
    },
    async getFilters() {
      return dataset.FOLDERS || [];
    },
    async getFilter(id) {
      return (dataset.FOLDERS || []).find((f) => f.id === Number(id));
    },
    async markFolderAsRead() {
      return true;
    }
  };

  const appMessagesManager = {
    async getHistory(options = {}) {
      return searchMessages(options);
    },
    async getSearch(options = {}) {
      return searchMessages(options);
    },
    async getSearchCounters(peerId, filters = [], _canCache = true, threadId) {
      return filters.map((filter) => ({
        _: 'messages.searchCounter',
        filter,
        count: searchMessages({peerId, inputFilter: filter, threadId, limit: 0}).count
      }));
    },
    async getMessageByPeer(peerId, mid) {
      const list = messagesByPeer.get(normalizePeerId(peerId)) || [];
      return list.find((m) => m.id === Number(mid));
    },
    async getForumTopics(peerId, query = '', _offsetDate = 0, _offsetId = 0, _offsetTopic = 0, limit = 100) {
      const topics = (topicsByPeer.get(normalizePeerId(peerId)) || [])
      .filter((t) => matchesText(t.title, query))
      .sort((a, b) => (b.index_0 || b.date || 0) - (a.index_0 || a.date || 0));
      return {
        _: 'messages.forumTopics',
        count: topics.length,
        topics: limit ? topics.slice(0, limit) : topics
      };
    },
    async getDialogOnly(peerId) {
      return dialogsByPeer.get(normalizePeerId(peerId));
    },
    async sendText({peerId, text}) {
      return {
        _: 'message',
        id: 990001,
        mid: 990001,
        peerId: normalizePeerId(peerId),
        fromId: dataset.SELF_USER?.id,
        date: Math.floor(Date.now() / 1000),
        message: text,
        pFlags: {out: true}
      };
    },
    async readHistory() {
      return true;
    },
    async readMessages() {
      return true;
    },
    async canForward() {
      return true;
    },
    async canDeleteMessage() {
      return true;
    }
  };

  const appPeersManager = {
    async getPeer(peerId) {
      return getPeer(peerId);
    },
    async getPeerTitle({peerId}) {
      return getPeerDisplayName(getPeer(peerId));
    },
    async getPeerUsername(peerId) {
      return getPeer(peerId)?.username || '';
    },
    async getPeerPhoto(peerId) {
      return getPeer(peerId)?.photo;
    },
    async getInputPeerById(peerId) {
      const id = normalizePeerId(peerId);
      if(id > 0) return {_: 'inputPeerUser', user_id: id, access_hash: '0'};
      const chat = getChat(id);
      if(chat?._ === 'channel') {
        return {_: 'inputPeerChannel', channel_id: chat.id, access_hash: '0'};
      }
      return {_: 'inputPeerChat', chat_id: normalizeChatId(id)};
    },
    async isUser(peerId) {
      return normalizePeerId(peerId) > 0;
    },
    async isAnyChat(peerId) {
      return normalizePeerId(peerId) < 0;
    },
    async isChannel(peerId) {
      return getChat(peerId)?._ === 'channel';
    },
    async isBroadcast(peerId) {
      return !!getChat(peerId)?.pFlags?.broadcast;
    },
    async isMegagroup(peerId) {
      return !!getChat(peerId)?.pFlags?.megagroup;
    },
    async isForum(peerId) {
      return !!getChat(peerId)?.pFlags?.forum;
    },
    async isForumTabs(peerId) {
      return !!getChat(peerId)?.pFlags?.forum_tabs;
    },
    async isBot(peerId) {
      return !!getUser(peerId)?.pFlags?.bot;
    }
  };

  const appChatsManager = {
    async getChat(chatId) {
      return getChat(chatId);
    },
    async isChannel(chatId) {
      return getChat(chatId)?._ === 'channel';
    },
    async isBroadcast(chatId) {
      return !!getChat(chatId)?.pFlags?.broadcast;
    },
    async isMegagroup(chatId) {
      return !!getChat(chatId)?.pFlags?.megagroup;
    },
    async isForum(chatId) {
      return !!getChat(chatId)?.pFlags?.forum;
    },
    async isForumTabs(chatId) {
      return !!getChat(chatId)?.pFlags?.forum_tabs;
    },
    async hasRights(chatId, action) {
      const chat = getChat(chatId);
      if(!chat) return false;
      if(action === 'view_participants') return !chat.pFlags?.broadcast;
      return true;
    },
    async getChannelRecommendations() {
      return {_: 'messages.chats', chats: []};
    }
  };

  const appUsersManager = {
    async getUser(userId) {
      return getUser(userId);
    },
    async getSelf() {
      return dataset.SELF_USER;
    },
    async getContactsPeerIds(query = '') {
      return Array.from(usersById.values())
      .filter((u) => u.pFlags?.contact && !u.pFlags?.self)
      .filter((u) => matchesText(getPeerDisplayName(u), query) || matchesText(u.username, query))
      .map((u) => u.id);
    },
    async searchContacts(query = '') {
      const myResults = await appUsersManager.getContactsPeerIds(query);
      const results = Array.from(peersById.entries())
      .filter(([, peer]) => matchesText(getPeerDisplayName(peer), query) || matchesText(peer.username, query))
      .map(([peerId]) => peerId);
      return {my_results: myResults, results};
    },
    async getCommonChats() {
      return {_: 'messages.chats', chats: [dataset.CHATS[0], dataset.CHATS[1]].filter(Boolean)};
    },
    async isBot(userId) {
      return !!getUser(userId)?.pFlags?.bot;
    },
    async isPremium(userId) {
      return !!getUser(userId)?.pFlags?.premium;
    },
    async testSelfSearch(query = '') {
      return matchesText('Saved Messages', query) || matchesText(dataset.SELF_USER?.username, query);
    }
  };

  const appProfileManager = {
    async getProfile(userId) {
      return dataset.PROFILES_BY_PEER?.[normalizePeerId(userId)];
    },
    async getChatFull(chatId) {
      return dataset.PROFILES_BY_PEER?.[-normalizeChatId(chatId)];
    },
    async getProfileByPeerId(peerId) {
      return dataset.PROFILES_BY_PEER?.[normalizePeerId(peerId)];
    },
    async getChannelParticipants({id, filter, limit = 50, offset = 0} = {}) {
      const chatId = normalizeChatId(id);
      const entry = dataset.PARTICIPANTS_BY_CHAT?.[chatId];
      if(!entry) {
        return {_: 'channels.channelParticipants', count: 0, participants: [], users: []};
      }
      const query = filter?.q || '';
      const filtered = entry.participants.filter((p) => {
        if(!query) return true;
        const user = getUser(p.user_id);
        return matchesText(getPeerDisplayName(user), query) || matchesText(user?.username, query);
      });
      const sliced = filtered.slice(offset, offset + limit);
      const userIds = new Set(sliced.map((p) => p.user_id));
      return {
        _: 'channels.channelParticipants',
        count: filtered.length,
        participants: sliced,
        users: entry.users.filter((u) => userIds.has(u.id))
      };
    },
    async getParticipants(options = {}) {
      return appProfileManager.getChannelParticipants(options);
    }
  };

  const appDocsManager = {
    async getDoc(docId) {
      return dataset.DOCUMENTS_BY_ID?.[String(docId)];
    },
    async downloadDoc(docOrId) {
      const id = typeof docOrId === 'object' ? String(docOrId.id) : String(docOrId);
      const blobs = getSampleBlobs();
      return blobs.byDocId[id] || new Blob(['synthetic-doc'], {type: 'application/octet-stream'});
    },
    async downloadDocURL(docOrId) {
      const blob = await appDocsManager.downloadDoc(docOrId);
      return typeof URL !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(blob) : '';
    }
  };

  const appNotificationsManager = {
    async getNotifySettings(peer) {
      const peerId = peer?.peer?.user_id || (peer?.peer?.channel_id ? -peer.peer.channel_id : undefined) || (peer?.peer?.chat_id ? -peer.peer.chat_id : undefined);
      const dialog = peerId !== undefined ? dialogsByPeer.get(peerId) : undefined;
      return dialog?.notify_settings || {_: 'peerNotifySettings', pFlags: {}};
    },
    async isPeerLocalMuted({peerId} = {}) {
      return isPeerMuted(peerId);
    },
    async togglePeerMute({peerId, muteUntil} = {}) {
      const id = normalizePeerId(peerId);
      const nextMuted = muteUntil !== undefined ? muteUntil > 0 : !isPeerMuted(id);
      muteOverrides.set(id, nextMuted);
      return nextMuted;
    }
  };

  const availableReactions = [
    {_: 'availableReaction', reaction: '👍', title: 'Thumbs Up', pFlags: {}},
    {_: 'availableReaction', reaction: '🔥', title: 'Fire', pFlags: {}},
    {_: 'availableReaction', reaction: '❤', title: 'Red Heart', pFlags: {}}
  ];

  const appReactionsManager = {
    async getAvailableReactions() {
      return availableReactions;
    },
    async getReaction(emoticon) {
      return availableReactions.find((r) => r.reaction === emoticon);
    },
    async getReactions(peerId, mids = []) {
      const list = messagesByPeer.get(normalizePeerId(peerId)) || [];
      return list.filter((m) => mids.includes(m.id)).map((m) => m.reactions).filter(Boolean);
    },
    async sendReaction() {
      return true;
    },
    async canDeleteParticipantReactions() {
      return false;
    }
  };

  const appStickersManager = {
    async getAllStickers() {
      return {_: 'messages.allStickers', sets: []};
    },
    async getStickerSet() {
      return {_: 'messages.stickerSet', set: null, packs: [], documents: []};
    },
    async getAnimatedEmojiSticker() {
      return undefined;
    },
    async preloadSticker() {
      return undefined;
    }
  };

  const appEmojiManager = {
    async getCustomEmojiDocument() {
      return undefined;
    },
    async getCustomEmojiDocuments(docIds = []) {
      return docIds.map(() => undefined);
    },
    async getCachedCustomEmojiDocuments(docIds = []) {
      return docIds.map(() => undefined);
    }
  };

  const apiManager = {
    async getUserId() {
      return dataset.SELF_USER?.id;
    },
    async invokeApi(method, params = {}) {
      switch(method) {
        case 'messages.getDialogs':
          return filterDialogs({filterId: params.folder_id ?? FOLDER_ID_ALL, limit: params.limit});
        case 'messages.getDialogFilters':
          return dataset.FOLDERS || [];
        case 'messages.getForumTopics': {
          const channelId = params.channel?.channel_id ?? params.peer?.channel_id;
          return appMessagesManager.getForumTopics(-Math.abs(channelId), params.q || '', 0, 0, 0, params.limit);
        }
        case 'channels.getParticipants': {
          const channelId = params.channel?.channel_id;
          return appProfileManager.getChannelParticipants({
            id: channelId,
            filter: params.filter,
            limit: params.limit,
            offset: params.offset
          });
        }
        case 'messages.search':
        case 'messages.getHistory': {
          const peer = params.peer;
          const peerId = peer?.user_id || (peer?.channel_id ? -peer.channel_id : (peer?.chat_id ? -peer.chat_id : undefined));
          const fromPeer = params.from_id;
          const fromPeerId = fromPeer?.user_id || (fromPeer?.channel_id ? -fromPeer.channel_id : undefined);
          return searchMessages({
            peerId,
            query: params.q || '',
            inputFilter: params.filter,
            fromPeerId,
            threadId: params.top_msg_id,
            limit: params.limit,
            offsetId: params.offset_id
          });
        }
        case 'users.getFullUser':
          return appProfileManager.getProfile(params.id?.user_id);
        case 'channels.getFullChannel':
          return appProfileManager.getChatFull(params.channel?.channel_id);
        case 'messages.getFullChat':
          return appProfileManager.getChatFull(params.chat_id);
        default:
          return {_: 'boolTrue'};
      }
    },
    async invokeApiSingle(method, params = {}) {
      return apiManager.invokeApi(method, params);
    }
  };

  return {
    dialogsStorage,
    appMessagesManager,
    appPeersManager,
    appChatsManager,
    appUsersManager,
    appProfileManager,
    appDocsManager,
    appNotificationsManager,
    appReactionsManager,
    appStickersManager,
    appEmojiManager,
    apiManager,
    seedStores: (options) => seedStores(dataset, options)
  };
}
