/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import noop from '@helpers/noop';
import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE, REAL_FOLDERS} from '@appManagers/constants';
import AppStorage from '@lib/storage';
import {AppManager} from '@appManagers/manager';
import {normalizePinnedOrder} from '@appManagers/utils/dialogs/getDialogPinnedIndex';
import {clearAccountLocalCache} from '@/ugram/storage/localCacheHydrator';
import {FilterType, GLOBAL_FOLDER_ID, getStorageAccountNumber} from '@lib/storages/dialogs/shared';
import {mirroringMethods} from '@lib/storages/dialogs/mirroring';
import {foldersAndUnreadMethods} from '@lib/storages/dialogs/foldersAndUnread';
import {crudAndQueryMethods} from '@lib/storages/dialogs/crudAndQuery';
import {forumsAndSavedMethods} from '@lib/storages/dialogs/forumsAndSaved';
import {pinnedMethods} from '@lib/storages/dialogs/pinned';

export {FilterType, GLOBAL_FOLDER_ID};

export default class DialogsStorage extends AppManager {
  constructor() {
    super();
    this.clear = (init = false) => {
      this.pendingMirroredDialogs?.clear();
      this.pendingMirroredDialogLists?.clear();
      this.syncPinnedDialogsPromises?.clear();
      if(!init) {
        this.storage.clear();
        const accountNumber = getStorageAccountNumber(this);
        if(accountNumber) {
          void clearAccountLocalCache(accountNumber).catch(noop);
        }
        this.allDialogsLoaded = {};
        this.appStateManager.pushToState('allDialogsLoaded', {});
        // * clear not numerable properties
        this.pinnedOrders = Object.assign({}, this.pinnedOrders);
        for(const folderId of REAL_FOLDERS) {
          this.resetPinnedOrder(folderId);
        }
        this.savePinnedOrders();
      } else {
        this.allDialogsLoaded = {};
        this.pinnedOrders = {};
        for(const folderId of REAL_FOLDERS) {
          this.pinnedOrders[folderId] = [];
        }
      }
      this.forumTopics = new Map();
      this.savedDialogsPromises = new Map();
      this.folders = {};
      this.dialogsOffsetDate = {};
      this.dialogsNum = 0;
      this.dialogsIndex = this.createSearchIndex();
      this.cachedResults = {
        query: '',
        count: 0,
        dialogs: [],
        folderId: 0
      };
      this.savedDialogs = {};
    };
    // only 0 and 1 folders
    this.onUpdateFolderPeers = (update) => {
      const peers = update.folder_peers;
      peers.forEach((folderPeer) => {
        const {folder_id, peer} = folderPeer;
        const peerId = this.appPeersManager.getPeerId(peer);
        const dialog = this.dropDialogFromFolders(peerId, undefined, true)[0];
        if(dialog) {
          if(dialog.pFlags?.pinned) {
            // * the pin belongs to the folder the dialog is LEAVING, not to the one it moves to
            this.handleDialogUnpinning(dialog, dialog.folder_id ?? FOLDER_ID_ALL);
          }
          dialog.folder_id = folder_id;
          this.generateIndexForDialog(dialog);
          this.pushDialog({dialog}); // need for simultaneously updatePinnedDialogs
        }
        this.appMessagesManager.scheduleHandleNewDialogs(peerId, dialog);
      });
    };
    this.onUpdateDialogPinned = (update) => {
      if(update._ === 'updateDialogPinned' && update.peer._ === 'dialogPeerCommunity') {
        this.appCommunitiesManager.handleCommunityDialogPinned(update.peer.community_id, !!update.pFlags.pinned, update.folder_id ?? FOLDER_ID_ALL);
        return;
      }
      if(update.peer._ !== 'dialogPeer') {
        return;
      }
      const peerId = this.appPeersManager.getPeerId(update.peer.peer);
      let dialog, folderId;
      if(update._ === 'updateDialogPinned') {
        folderId = update.folder_id ?? FOLDER_ID_ALL;
        dialog = this.getDialogOnly(peerId);
      } else {
        folderId = this.appPeersManager.peerId;
        dialog = this.getAnyDialog(this.appPeersManager.peerId, peerId);
      }
      this.handleDialogTogglePinned(dialog, update.pFlags.pinned, folderId, peerId);
    };
    this.onUpdatePinnedForumTopic = (update) => {
      const peerId = this.appPeersManager.getPeerId(update.peer);
      const channelId = peerId.isAnyChat() ? peerId.toChatId() : undefined;
      const topicId = this.appMessagesIdsManager.generateMessageId(update.topic_id, channelId);
      const topic = this.getForumTopic(peerId, topicId);
      if(!topic) {
        return;
      }
      this.handleDialogTogglePinned(topic, update.pFlags.pinned, this.getFilterIdForForum(topic));
    };
    this.onUpdatePinnedDialogs = (update) => {
      const isSaved = update._ === 'updatePinnedSavedDialogs';
      const folderId = isSaved ? this.appPeersManager.peerId : (update.folder_id ?? FOLDER_ID_ALL);
      if(update.order) {
        const order = normalizePinnedOrder(update.order.flatMap((peer) => {
          if(peer._ === 'dialogPeer') {
            return [this.appPeersManager.getPeerId(peer.peer)];
          } else if(peer._ === 'dialogPeerCommunity') {
            return [peer.community_id.toPeerId(true)];
          }
          return [];
        }));
        this.handleDialogsPinned(folderId, order);
        this.appCommunitiesManager?.handlePinnedDialogsOrder?.(folderId);
      } else {
        void this.syncPinnedDialogs(folderId, {isSaved});
      }
    };
    this.onUpdatePinnedForumTopics = async(update) => {
      const peerId = this.appPeersManager.getPeerId(update.peer);
      const channelId = peerId.isAnyChat() ? peerId.toChatId() : undefined;
      const forumTopics = this.forumTopics.get(peerId);
      if(!forumTopics) {
        return;
      }
      const filterId = peerId;
      if(update.order) {
        const order = update.order.map((topicId) => this.appMessagesIdsManager.generateMessageId(topicId, channelId));
        this.handleDialogsPinned(filterId, order);
      } else {
        const limit = await this.apiManager.getLimit('topicPin', true);
        const promise = this.apiManager.invokeApi('messages.getForumTopics', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          limit,
          offset_date: 0,
          offset_id: 0,
          offset_topic: 0
        });
        const result = await this.processTopics(peerId, promise);
        const topics = result.topics;
        const pinned = topics.filter((topic) => topic.pFlags.pinned);
        this.handleDialogsPinned(filterId, pinned.map((topic) => topic.id));
      }
    };
    this.onUpdateChannelViewForumAsMessages = (update) => {
      const peerId = update.channel_id.toPeerId(true);
      const dialog = this.getDialogOnly(peerId);
      if(!dialog) {
        return;
      }
      if(update.enabled) {
        dialog.pFlags.view_forum_as_messages = true;
      } else {
        delete dialog.pFlags.view_forum_as_messages;
      }
      this.setDialogToState(dialog);
    };
    this.name = 'DIALOGS';
  }

  after() {
    this.clear(true);
    const onFilterUpdate = (filter) => {
      const dialogs = this.getCachedDialogs(false);
      let mirroredAny = false;
      for(let i = 0; i < dialogs.length; ++i) {
        const dialog = dialogs[i];
        if(this.processDialogForFilter(dialog, filter)) {
          this.mirrorDialog(dialog);
          this.persistDialogToLocalCache(dialog);
          mirroredAny = true;
        }
      }
      if(mirroredAny) {
        this.flushMirroredDialogs();
      }
    };
    this.rootScope.addEventListener('filter_order', () => {
      const dialogs = this.getCachedDialogs(false);
      for(const filterId in this.folders) {
        if(!this.isVirtualFilter(+filterId)) {
          delete this.folders[filterId];
        }
      }
      for(let i = 0; i < dialogs.length; ++i) {
        const dialog = dialogs[i];
        this.processDialogForFilters(dialog);
        this.mirrorDialog(dialog);
        this.persistDialogToLocalCache(dialog);
      }
      if(dialogs.length) {
        this.flushMirroredDialogs();
      }
    });
    this.rootScope.addEventListener('filter_update', onFilterUpdate);
    this.rootScope.addEventListener('filter_new', onFilterUpdate);
    this.rootScope.addEventListener('filter_delete', (filter) => {
      const dialogs = this.getCachedDialogs(false);
      const indexKey = this.getDialogIndexKeyByFilterId(filter.id);
      let mirroredAny = false;
      for(let i = 0; i < dialogs.length; ++i) {
        const dialog = dialogs[i];
        if(indexKey in dialog) {
          delete dialog[indexKey];
          this.mirrorDialog(dialog);
          this.persistDialogToLocalCache(dialog);
          mirroredAny = true;
        }
      }
      delete this.folders[filter.id];
      if(mirroredAny) {
        this.flushMirroredDialogs();
      }
    });
    this.rootScope.addEventListener('dialog_notify_settings', (dialog) => {
      this.processChangedUnreadOrUnmuted(dialog.peerId);
    });
    this.rootScope.addEventListener('chat_update', (chatId) => {
      const peerId = chatId.toPeerId(true);
      const dialog = this.getDialogOnly(peerId);
      if(dialog && !this.canSaveDialog(peerId, dialog)) {
        this.dropDialogOnDeletion(peerId);
      }
    });
    this.rootScope.addEventListener('chat_toggle_forum', ({chatId, enabled}) => {
      const peerId = chatId.toPeerId(true);
      if(!enabled) {
        this.flushForumTopicsCache(peerId);
      }
      this.processChangedUnreadOrUnmuted(peerId);
    });
    this.rootScope.addEventListener('premium_toggle', () => {
      [FOLDER_ID_ALL, FOLDER_ID_ARCHIVE].forEach((folderId) => {
        this.apiUpdatesManager.processLocalUpdate({_: 'updatePinnedDialogs', folder_id: folderId});
      });
    });
    this.rootScope.addEventListener('state_synchronized', () => {
      void this.syncPinnedDialogs(FOLDER_ID_ALL).catch(noop);
      if(
        this.getFolderDialogs(FOLDER_ID_ARCHIVE, false).length ||
        this.getPinnedOrders(FOLDER_ID_ARCHIVE).length
      ) {
        void this.syncPinnedDialogs(FOLDER_ID_ARCHIVE).catch(noop);
      }
    });
    this.apiUpdatesManager.addMultipleEventsListeners({
      updateFolderPeers: this.onUpdateFolderPeers,
      updateDialogPinned: this.onUpdateDialogPinned,
      updateSavedDialogPinned: this.onUpdateDialogPinned,
      updatePinnedForumTopic: this.onUpdatePinnedForumTopic,
      updatePinnedDialogs: this.onUpdatePinnedDialogs,
      updatePinnedSavedDialogs: this.onUpdatePinnedDialogs,
      updatePinnedForumTopics: this.onUpdatePinnedForumTopics,
      updateChannelViewForumAsMessages: this.onUpdateChannelViewForumAsMessages
    });
    return Promise.all([
      this.appStateManager.getState(),
      this.appStoragesManager.loadStorage('dialogs')
    ]).then(([state, {results: dialogs, storage}]) => {
      this.storage = storage;
      this.dialogs = this.storage.getCache();
      // * repair orders persisted before saveDialog started cleaning the folder a pinned dialog
      // * left: a dialog can only be pinned in the folder it lives in, and a foreign entry stays
      // * forever, silently eating the pin limit
      const cachedFolderIds = new Map();
      for(const dialog of dialogs) {
        if(dialog) {
          cachedFolderIds.set(dialog.peerId, dialog.folder_id ?? FOLDER_ID_ALL);
        }
      }
      let hasForeignPinned = false;
      for(const folderId of REAL_FOLDERS) {
        const order = state.pinnedOrders[folderId];
        if(!order) {
          continue;
        }
        const filtered = normalizePinnedOrder(order.filter((peerId) => {
          const cachedFolderId = cachedFolderIds.get(peerId);
          return cachedFolderId === undefined || cachedFolderId === folderId;
        }));
        hasForeignPinned || (hasForeignPinned = filtered.length !== order.length);
        const _order = this.getPinnedOrders(folderId);
        _order.splice(0, _order.length, ...filtered);
      }
      if(hasForeignPinned) {
        this.savePinnedOrders();
      }
      if(dialogs.length) {
        AppStorage.freezeSaving(this.setDialogsFromState.bind(this, dialogs), ['chats', 'dialogs', 'messages', 'users']);
      }
      this.allDialogsLoaded = {...state.allDialogsLoaded};
      if(dialogs.length) {
        this.appDraftsManager.addMissedDialogs();
      }
      this.mirrorAllDialogs();
    });
  }
}

Object.assign(
  DialogsStorage.prototype,
  mirroringMethods,
  foldersAndUnreadMethods,
  crudAndQueryMethods,
  forumsAndSavedMethods,
  pinnedMethods
);
