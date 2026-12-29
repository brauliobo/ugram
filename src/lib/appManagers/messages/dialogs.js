import deferredPromise from '@helpers/cancellablePromise';
import {nextRandomUint} from '@helpers/random';
import {GLOBAL_FOLDER_ID, FilterType} from '@lib/storages/dialogs';
import {FOLDER_ID_ARCHIVE, FOLDER_ID_ALL, REAL_FOLDERS, MUTE_UNTIL} from '@appManagers/constants';
import forEachReverse from '@helpers/array/forEachReverse';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import getDialogIndex from '@appManagers/utils/dialogs/getDialogIndex';
import pause from '@helpers/schedulers/pause';
import makeError from '@helpers/makeError';
import {isDialog, isSavedDialog, isForumTopic, isMonoforumDialog} from '@appManagers/utils/dialogs/isDialog';
import getDialogKey from '@appManagers/utils/dialogs/getDialogKey';
import filterUnique from '@helpers/array/filterUnique';
import {getOfflineSafeLimit} from '@/ugram/storage/offlineOutbox';

export class MessagesDialogsMixin {
  setDialogTopMessage(message, dialog = this.getDialogOnly(message.peerId)) {
      if(!dialog) {
          return;
      }
      dialog.top_message = message.mid;
      const historyStorage = this.getHistoryStorage(message.peerId, isDialog(dialog) ? undefined : getDialogKey(dialog));
      historyStorage._maxId = message.mid;
      this.dialogsStorage.generateIndexForDialog(dialog, false, message);
      this.scheduleHandleNewDialogs(message.peerId, dialog);
  }

  fillConversations(folderId = GLOBAL_FOLDER_ID) {
      const key = '' + folderId;
      const promises = this.fillConversationsPromises;
      return promises[key] ??= (async() => {
          const middleware = this.middleware.get();
          while(!this.dialogsStorage.isDialogsLoaded(folderId)) {
              const result = await this.getTopMessages({limit: 100, folderId});
              if(!middleware() || !result || result.isEnd) {
                  break;
              }
          }
      })().finally(() => {
          delete promises[key];
      });
  }

  getTopMessages({limit, folderId, query, offsetTopic, filterType = this.dialogsStorage.getFilterType(folderId), excludeCommunityDialogs = folderId !== FOLDER_ID_ARCHIVE}) {
      const log = this.log.bindPrefix('getTopMessages-' + nextRandomUint(16));
      // const dialogs = this.dialogsStorage.getFolder(folderId);
      const offsetId = 0;
      let offsetPeerId;
      let offsetIndex = 0;
      query || (query = undefined);
      let offsetDate = this.dialogsStorage.getOffsetDate(folderId);
      if(offsetDate) {
          offsetIndex = offsetDate * 0x10000;
          offsetDate += this.timeManager.getServerTimeOffset();
      }
      const useLimit = 100;
      const middleware = this.middleware.get();
      const isSearch = !!query;
      const peerId = this.dialogsStorage.isVirtualFilter(folderId) ? folderId : undefined;
      const processResult = (result) => {
          if(!middleware() ||
              result._ === 'messages.dialogsNotModified' ||
              result._ === 'messages.savedDialogsNotModified') {
              return null;
          }
          log('result', result);
          const pinnedFolderId = folderId === GLOBAL_FOLDER_ID ? FOLDER_ID_ALL : folderId;
          const shouldResetPinnedOrder = !peerId &&
              !offsetId &&
              !offsetDate &&
              !offsetPeerId &&
              REAL_FOLDERS.has(pinnedFolderId);
          if(!peerId && !offsetDate) {
              log('adding missed dialogs');
              // telegramMeWebManager.setAuthorized(true);
              this.appDraftsManager.addMissedDialogs();
          }
          this.saveApiResult(result);
          let maxSeenIdIncremented = !!offsetDate;
          let hasPrepend = false;
          const noIdsDialogs = new Map();
          const updatedDialogs = new Map();
          const setFolderId = folderId === GLOBAL_FOLDER_ID ? FOLDER_ID_ALL : folderId;
          const saveGlobalOffset = (!!peerId && !isSearch) || folderId === GLOBAL_FOLDER_ID;
          let items;
          if(result._ === 'messages.forumTopics') {
              items = result.topics;
          }
          else if(result._ === 'messages.savedDialogs' || result._ === 'messages.savedDialogsSlice') {
              items = result.dialogs;
          }
          else {
              items = this.dialogsStorage.filterDialogsForStorage(result.dialogs, shouldResetPinnedOrder ? (order) => {
                  log('seeding pinned order', pinnedFolderId, order);
                  this.dialogsStorage.handleDialogsPinned(pinnedFolderId, order, {skipMissingReload: true});
                  if(pinnedFolderId === FOLDER_ID_ALL) {
                      this.appCommunitiesManager.handlePinnedDialogsOrder(pinnedFolderId);
                  }
              } : undefined, pinnedFolderId);
          }
          log('saving', {setFolderId, saveGlobalOffset, noIdsDialogs, isSearch});
          forEachReverse(items, (dialog, idx, arr) => {
              if(!dialog) {
                  arr.splice(idx, 1);
                  return;
              }
              const existingPeerId = isDialog(dialog) ? (dialog.peerId ?? this.dialogsStorage.getDialogPeerId(dialog)) : undefined;
              const existingDialog = existingPeerId !== undefined ? this.dialogsStorage.getDialogOnly?.(existingPeerId) : undefined;
              const prevIndex = existingDialog ? getDialogIndex(existingDialog) : undefined;
              const prevPinned = !!existingDialog?.pFlags?.pinned;
              // ! никогда не передавать сюда folderId: ответ по папке 1 содержит ещё и закреплённые
              // ! диалоги папки 0 (см. комментарий у запроса), а folder_id сервер проставляет сам
              this.dialogsStorage.saveDialog({
                  dialog,
                  ignoreOffsetDate: !isSearch,
                  saveGlobalOffset
              });
              if(dialog.peerId === undefined) {
                  arr.splice(idx, 1);
                  // this.log.error('bugged dialog?', dialog);
                  // debugger;
                  return;
              }
              if(isDialog(dialog) && (!existingDialog || getDialogIndex(dialog) !== prevIndex || !!dialog.pFlags?.pinned !== prevPinned)) {
                  updatedDialogs.set(dialog.peerId, {dialog});
              }
              if(!maxSeenIdIncremented &&
                  !this.appPeersManager.isChannel(dialog.peerId || this.dialogsStorage.getDialogPeerId(dialog))) {
                  this.incrementMaxSeenId(dialog.top_message);
                  maxSeenIdIncremented = true;
              }
              // if(!folderId && !dialog.folder_id) {
              //   this.lolSet.add(dialog.peerId);
              // }
              if(offsetIndex && getDialogIndex(dialog) > offsetIndex) {
                  this.scheduleHandleNewDialogs(dialog.peerId, dialog);
                  hasPrepend = true;
              }
              // ! это может случиться, если запрос идёт не по папке 0, а по 1. почему-то read'ов нет
              // ! в итоге, чтобы получить 1 диалог, делается первый запрос по папке 0, потом запрос для архивных по папке 1, и потом ещё перезагрузка архивного диалога
              if(!peerId &&
                  !isSavedDialog(dialog) &&
                  !getServerMessageId(dialog.read_inbox_max_id) &&
                  !getServerMessageId(dialog.read_outbox_max_id) &&
                  !dialog.unread_count &&
                  getServerMessageId(dialog.top_message)) {
                  noIdsDialogs.set(dialog.peerId, {dialog: dialog});
                  this.log.error('noIdsDialogs', dialog, params);
              }
              else if(dialog.top_message) { // * fix sending status
                  const topMessage = this.getMessageByPeer(dialog.peerId, dialog.top_message);
                  if(topMessage) {
                      if(this.setMessageUnreadByDialog(topMessage, dialog)) {
                          this.setMessageToStorage(this.getHistoryMessagesStorage(dialog.peerId), topMessage);
                      }
                      this.dialogsStorage.setDialogToState(dialog);
                  }
              }
          });
          if(noIdsDialogs.size) {
              // setTimeout(() => { // test bad situation
              const peerIds = [...noIdsDialogs.keys()];
              const promises = peerIds.map((peerId) => this.reloadConversation(peerId));
              Promise.all(promises).then(() => {
                  this.rootScope.dispatchEvent('dialogs_multiupdate', noIdsDialogs);
                  for(let i = 0; i < peerIds.length; ++i) {
                      const peerId = peerIds[i];
                      this.rootScope.dispatchEvent('dialog_unread', {
                          peerId,
                          dialog: this.getDialogOnly(peerId)
                      });
                  }
              });
              // }, 10e3);
          }
          const rawCount = result.count;
          const count = (excludeCommunityDialogs &&
              !isSearch &&
              filterType === FilterType.Folder) ? Math.max(0, (rawCount || 0) - this.appCommunitiesManager.getCommunityDialogsCount()) : rawCount;
          // exclude empty draft dialogs
          const folderDialogs = this.dialogsStorage.getFolderDialogs(folderId, false);
          let dialogsLength = 0;
          if(!isSearch)
              for(let i = 0, length = folderDialogs.length; i < length; ++i) {
                  const dialog = folderDialogs[i];
                  if(getServerMessageId(dialog.top_message) || dialog.draft) {
                      ++dialogsLength;
                  }
                  else {
                      this.log.error('something strange with dialog', dialog);
                  }
              }
          let isEnd;
          if(isSearch) {
              isEnd = !count || items.length === count;
          }
          else {
              isEnd = /* limit > dialogsResult.dialogs.length || */
                  !count ||
                      dialogsLength >= count ||
                      !items.length;
          }
          if(isEnd && !isSearch) {
              this.dialogsStorage.setDialogsLoaded(folderId, true);
          }
          if(hasPrepend) {
              this.scheduleHandleNewDialogs();
          }
          else {
              this.dialogsStorage.flushMirroredDialogs?.();
              this.rootScope.dispatchEvent('dialogs_multiupdate', updatedDialogs);
          }
          log('end', {isEnd, hasPrepend, offsetDate: this.dialogsStorage.getOffsetDate(folderId)});
          const dialogs = items;
          const slicedDialogs = limit === useLimit ? dialogs : dialogs.slice(0, limit);
          return {
              isEnd: isEnd && slicedDialogs[slicedDialogs.length - 1] === dialogs[dialogs.length - 1],
              count: Math.max(count || 0, items.length),
              dialogs: slicedDialogs
          };
      };
      const requestOptions = {
          // timeout: APITIMEOUT,
          noErrorBox: true
      };
      let promise, method, params;
      if(filterType === FilterType.Forum) {
          // ! topics are paginated by the offsets of the LAST topic of the previous page, not by the
          // ! folder's global offset date: the latter is never filled for forums (it comes from the
          // ! peer's own history, which topics don't share), so paging with it repeats the first page
          // ! forever and the list freezes after ~100 topics.
          // ! the top message is read from the peer's own storage: a botforum's peer is a user, so its
          // ! mids are legacy ones and a by-id lookup could pick another chat's message
          const offsetTopicMessage = offsetTopic &&
              this.getMessageFromStorage(this.getHistoryMessagesStorage(peerId), offsetTopic.top_message);
          promise = this.apiManager.invokeApiSingleProcess({
              method: method = 'messages.getForumTopics',
              params: params = {
                  peer: this.appPeersManager.getInputPeerById(peerId),
                  limit: useLimit,
                  offset_date: (offsetTopicMessage === null || offsetTopicMessage === void 0 ? void 0 : offsetTopicMessage.date) || (offsetTopic === null || offsetTopic === void 0 ? void 0 : offsetTopic.date) || 0,
                  offset_id: offsetTopic ? getServerMessageId(offsetTopic.top_message) : 0,
                  offset_topic: offsetTopic ? getServerMessageId(offsetTopic.id) : 0,
                  q: query
              },
              options: requestOptions,
              processResult: (result) => {
                  result = this.dialogsStorage.processTopics(peerId, result);
                  return processResult(result);
              }
          });
      }
      else if(filterType === FilterType.Saved) {
          promise = this.apiManager.invokeApiSingleProcess({
              method: method = 'messages.getSavedDialogs',
              params: params = {
                  offset_date: offsetDate,
                  offset_id: offsetId,
                  offset_peer: this.appPeersManager.getInputPeerById(offsetPeerId),
                  limit: useLimit,
                  hash: '0'
              },
              options: requestOptions,
              processResult
          });
      }
      else {
          // ! ВНИМАНИЕ: ОЧЕНЬ СЛОЖНАЯ ЛОГИКА:
          // ! если делать запрос сначала по папке 0, потом по папке 1, по индексу 0 в массиве будет один и тот же диалог, с dialog.pFlags.pinned, ЛОЛ???
          // ! т.е., с запросом folder_id: 1, и exclude_pinned: 0, в результате будут ещё и закреплённые с папки 0
          promise = this.apiManager.invokeApiSingleProcess({
              method: method = 'messages.getDialogs',
              params: params = {
                  folder_id: folderId,
                  offset_date: offsetDate,
                  offset_id: offsetId,
                  offset_peer: this.appPeersManager.getInputPeerById(offsetPeerId),
                  limit: useLimit,
                  hash: '0'
              },
              options: requestOptions,
              processResult
          });
      }
      log('invoke', method, params);
      return promise;
  }

  getDialogOnly(peerId) {
      return this.dialogsStorage.getDialogOnly(peerId);
  }

  reloadConversationOrTopic(peerId, threadId) {
      if(threadId) {
          this.dialogsStorage.getForumTopicById(peerId, threadId);
      }
      else {
          this.reloadConversation(peerId);
      }
  }

  reloadConversation(inputPeer, useThrottled) {
      const log = this.log.bindPrefix('reloadConversation');
      let promise;
      if(inputPeer !== undefined) {
          const peerId = this.appPeersManager.getPeerId(inputPeer);
          let obj = this.reloadConversationsPeers.get(peerId);
          if(obj && (useThrottled || !obj.sentRequest)) {
              promise = obj.promise;
          }
          log.warn({peerId, throttled: !!promise, sentRequest: obj === null || obj === void 0 ? void 0 : obj.sentRequest});
          if(promise) {
              return promise;
          }
          promise = deferredPromise();
          this.reloadConversationsPeers.set(peerId, obj = {
              inputDialogPeer: this.appPeersManager.getInputDialogPeerById(inputPeer),
              promise
          });
      }
      if(this.reloadConversationsPromise) {
          return promise || this.reloadConversationsPromise;
      }
      log('creating throttled promise');
      this.reloadConversationsPromise = pause(0).then(() => {
          const reloadConversationsPeers = new Map(this.reloadConversationsPeers);
          const inputDialogPeers = [...reloadConversationsPeers.values()].map((obj) => {
              obj.sentRequest = true;
              return obj.inputDialogPeer;
          });
          const fullfillLeft = () => {
              log('fullfilling left', reloadConversationsPeers);
              for(const [peerId, obj] of reloadConversationsPeers) {
                  if(this.reloadConversationsPeers.get(peerId) === obj) {
                      this.reloadConversationsPeers.delete(peerId);
                  }
                  obj.promise.resolve(undefined);
              }
          };
          const invoke = async() => {
              for(;;) {
                  const result = await this.apiManager.invokeApi('messages.getPeerDialogs', {peers: inputDialogPeers}, {floodMaxTimeout: Infinity});
                  const currentState = this.apiUpdatesManager.updatesState;
                  const {state} = result;
                  if(currentState.pts && currentState.pts !== state.pts) {
                      this.log.warn('current pts is different, will try again', currentState.pts, state.pts);
                      await pause(500);
                      continue;
                  }
                  return result;
              }
          };
          return invoke().then((result) => {
              log('result', result);
              for(const [peerId, obj] of reloadConversationsPeers) {
                  if(this.reloadConversationsPeers.get(peerId) === obj) {
                      this.reloadConversationsPeers.delete(peerId);
                  }
              }
              this.dialogsStorage.applyDialogs(result);
              result.dialogs.forEach((dialog) => {
                  if(dialog._ !== 'dialog') {
                      return;
                  }
                  const peerId = dialog.peerId;
                  if(!peerId) {
                      return;
                  }
                  const obj = reloadConversationsPeers.get(peerId);
                  obj.promise.resolve(dialog);
                  reloadConversationsPeers.delete(peerId);
              });
          }, (err) => {
              log.error(err);
          }).then(() => {
              fullfillLeft();
              this.reloadConversationsPromise = null;
              if(this.reloadConversationsPeers.size) {
                  this.reloadConversation();
              }
          });
      });
      return promise || this.reloadConversationsPromise;
  }

  getConversationPreviews(peerIds) {
      return filterUnique(peerIds).map((peerId) => {
          const dialog = this.getDialogOnly(peerId);
          const historyTopMessage = this.getHistoryStorage(peerId).maxId;
          const dialogLastMessage = (dialog === null || dialog === void 0 ? void 0 : dialog.top_message) ?
              this.getMessageByPeer(peerId, dialog.top_message) :
              undefined;
          return {
              peerId,
              dialog,
              lastMessage: dialogLastMessage || (historyTopMessage ?
                  this.getMessageByPeer(peerId, historyTopMessage) :
                  undefined)
          };
      });
  }

  loadConversationPreview(peerId) {
      const currentPromise = this.conversationPreviewPromises.get(peerId);
      if(currentPromise) {
          return currentPromise;
      }
      let resolvePreview;
      const promise = new Promise((resolve) => {
          resolvePreview = resolve;
      });
      this.conversationPreviewPromises.set(peerId, promise);
      this.conversationPreviewLoadQueue.push({
          load: async() => {
              try {
                  const result = await this.getHistory({
                      peerId,
                      limit: 1,
                      previewOnly: true
                  });
                  const mid = result.history[0];
                  resolvePreview({
                      peerId,
                      dialog: this.getDialogOnly(peerId),
                      lastMessage: mid ? this.getMessageByPeer(peerId, mid) : undefined
                  });
              }
              catch(_a) {
                  resolvePreview({
                      peerId,
                      dialog: this.getDialogOnly(peerId)
                  });
              }
          }
      });
      void promise.finally(() => {
          if(this.conversationPreviewPromises.get(peerId) === promise) {
              this.conversationPreviewPromises.delete(peerId);
          }
      });
      return promise;
  }

  loadConversationPreviews(peerIds) {
      peerIds = filterUnique(peerIds);
      return Promise.all(peerIds.map((peerId) => {
          return this.loadConversationPreview(peerId);
      }));
  }

  editPeerFolders(peerIds, folderId) {
      if(!REAL_FOLDERS.has(folderId)) {
          throw makeError('UNKNOWN');
      }
      if(this.isOffline()) {
          this.apiUpdatesManager.processLocalUpdate({
              _: 'updateFolderPeers',
              folder_peers: peerIds.map((peerId) => ({
                  _: 'folderPeer',
                  peer: this.appPeersManager.getOutputPeer(peerId),
                  folder_id: folderId
              })),
              pts: undefined,
              pts_count: undefined
          });
          return Promise.all(peerIds.map((peerId) => this.getOfflineOutbox().enqueue({
              kind: 'archive_peer',
              coalesceKey: `archive:${peerId}`,
              peerId,
              payload: {peerId, folderId}
          }))).then(() => undefined);
      }
      this.apiManager.invokeApi('folders.editPeerFolders', {
          folder_peers: peerIds.map((peerId) => {
              return {
                  _: 'inputFolderPeer',
                  peer: this.appPeersManager.getInputPeerById(peerId),
                  folder_id: folderId
              };
          })
      }).then((updates) => {
          peerIds.forEach((peerId) => {
              if(folderId === FOLDER_ID_ALL) {
                  this.appProfileManager.refreshPeerSettingsIfNeeded(peerId);
              }
          });
          // this.log('editPeerFolders updates:', updates);
          this.apiUpdatesManager.processUpdateMessage(updates); // WARNING! возможно тут нужно добавлять channelId, и вызывать апдейт для каждого канала отдельно
      });
  }

  async replayOfflineArchivePeer(item) {
      const {peerId, folderId} = item.payload;
      const updates = await this.apiManager.invokeApi('folders.editPeerFolders', {
          folder_peers: [{
              _: 'inputFolderPeer',
              peer: this.appPeersManager.getInputPeerById(peerId),
              folder_id: folderId
          }]
      });
      if(folderId === FOLDER_ID_ALL) {
          this.appProfileManager.refreshPeerSettingsIfNeeded(peerId);
      }
      this.apiUpdatesManager.processUpdateMessage(updates);
  }

  getFilter(filterId) {
      return this.filtersStorage.getFilter(filterId);
  }

  async toggleDialogPin(options) {
      var _a;
      let {peerId, topicOrSavedId, filterId} = options;
      if(filterId !== undefined && !REAL_FOLDERS.has(filterId)) {
          return this.filtersStorage.toggleDialogPin(peerId, filterId);
      }
      const dialog = this.dialogsStorage.getAnyDialog(peerId, topicOrSavedId);
      if(!dialog)
          throw undefined;
      const isSaved = isSavedDialog(dialog);
      const isTopic = isForumTopic(dialog);
      const _isDialog = isDialog(dialog);
      filterId !== null && filterId !== void 0 ? filterId : (filterId = this.dialogsStorage.getDialogFilterId(dialog));
      const pinned = ((_a = dialog.pFlags) === null || _a === void 0 ? void 0 : _a.pinned) ? undefined : true;
      if(pinned) {
          let limitType;
          if(isSaved) {
              limitType = 'savedPin';
          }
          else if(isTopic) {
              limitType = 'topicPin';
          }
          else {
              limitType = filterId === FOLDER_ID_ARCHIVE ? 'folderPin' : 'pin';
          }
          const max = await getOfflineSafeLimit(this.apiManager, this.appStateManager, this.rootScope, limitType, 5);
          if(this.dialogsStorage.getVisiblePinnedCount(filterId) >= max) {
              throw makeError(!_isDialog ? 'PINNED_TOO_MUCH' : 'PINNED_DIALOGS_TOO_MUCH');
          }
      }
      if(isTopic) {
          return this.updatePinnedForumTopic(peerId, topicOrSavedId, pinned);
      }
      if(isSaved) {
          if(this.isOffline()) {
              this.apiUpdatesManager.saveUpdate({
                  _: 'updateSavedDialogPinned',
                  peer: this.appPeersManager.getDialogPeer(topicOrSavedId),
                  pFlags: pinned ? {pinned} : {}
              });
              return this.getOfflineOutbox().enqueue({
                  kind: 'toggle_pin_dialog',
                  coalesceKey: `pin_dialog:saved:${topicOrSavedId}`,
                  peerId: topicOrSavedId,
                  payload: {peerId: topicOrSavedId, topicOrSavedId, pinned: !!pinned, isSaved: true}
              }).then(() => undefined);
          }
          return this.apiManager.invokeApi('messages.toggleSavedDialogPin', {
              peer: this.appPeersManager.getInputDialogPeerById(topicOrSavedId),
              pinned
          }).then(() => {
              this.apiUpdatesManager.saveUpdate({
                  _: 'updateSavedDialogPinned',
                  peer: this.appPeersManager.getDialogPeer(topicOrSavedId),
                  pFlags: pinned ? {pinned} : {}
              });
          });
      }
      return this.setDialogPin({
          peerId,
          pinned: !!pinned,
          folderId: filterId
      });
  }

  setDialogPin(options) {
      const {peerId, pinned, folderId, applyUpdate = true} = options;
      if(this.isOffline()) {
          if(applyUpdate) {
              this.applyDialogPinUpdate({peerId, pinned, folderId});
          }
          return this.getOfflineOutbox().enqueue({
              kind: 'toggle_pin_dialog',
              coalesceKey: `pin_dialog:${peerId}:${folderId ?? 0}`,
              peerId,
              payload: {peerId, pinned: !!pinned, folderId}
          }).then(() => undefined);
      }
      return this.apiManager.invokeApi('messages.toggleDialogPin', {
          peer: this.appPeersManager.getInputDialogPeerById(peerId),
          pinned: pinned || undefined
      }).then(() => {
          if(applyUpdate) {
              this.applyDialogPinUpdate({peerId, pinned, folderId});
          }
      });
  }

  async replayOfflineTogglePinDialog(item) {
      const {peerId, topicOrSavedId, pinned, isSaved} = item.payload;
      if(isSaved) {
          await this.apiManager.invokeApi('messages.toggleSavedDialogPin', {
              peer: this.appPeersManager.getInputDialogPeerById(topicOrSavedId || peerId),
              pinned: pinned || undefined
          });
          return;
      }
      await this.apiManager.invokeApi('messages.toggleDialogPin', {
          peer: this.appPeersManager.getInputDialogPeerById(peerId),
          pinned: pinned || undefined
      });
  }

  applyDialogPinUpdate(options) {
      const {peerId, pinned, folderId} = options;
      this.apiUpdatesManager.saveUpdate({
          _: 'updateDialogPinned',
          peer: this.appPeersManager.getDialogPeer(peerId),
          folder_id: folderId,
          pFlags: pinned ? {pinned: true} : {}
      });
  }

  async markDialogUnread({peerId, read, monoforumThreadId}) {
      var _b;
      const dialog = monoforumThreadId ?
          this.monoforumDialogsStorage.getDialogByParent(peerId, monoforumThreadId) :
          this.getDialogOnly(peerId);
      if(!dialog)
          return Promise.reject();
      if(this.appPeersManager.isForum(peerId) &&
          dialog._ === 'dialog' &&
          !dialog.pFlags.view_forum_as_messages &&
          (read || (await this.dialogsStorage.getForumUnreadCount(peerId)))) {
          const folder = this.dialogsStorage.getFolder(peerId);
          for(const topicId of folder.unreadPeerIds) {
              const forumTopic = this.dialogsStorage.getForumTopic(peerId, topicId);
              this.readHistory({peerId, maxId: forumTopic.top_message, threadId: topicId, force: true});
          }
          return;
      }
      const unread = read || ((_b = dialog.pFlags) === null || _b === void 0 ? void 0 : _b.unread_mark) ? undefined : true;
      if(!unread && dialog.unread_count) {
          const promise = this.readHistory({
              peerId,
              monoforumThreadId,
              maxId: dialog.top_message,
              force: true
          });
          if(!dialog.pFlags.unread_mark) {
              return promise;
          }
      }
      if(this.isOffline()) {
          const pFlags = unread ? {unread} : {};
          this.onUpdateDialogUnreadMark({
              _: 'updateDialogUnreadMark',
              peer: this.appPeersManager.getDialogPeer(peerId),
              saved_peer_id: monoforumThreadId ?
                  this.appPeersManager.getOutputPeer(monoforumThreadId) :
                  undefined,
              pFlags
          });
          return this.getOfflineOutbox().enqueue({
              kind: 'mark_unread',
              coalesceKey: `mark_unread:${peerId}:${monoforumThreadId || 0}`,
              peerId,
              payload: {peerId, unread: !!unread, monoforumThreadId}
          }).then(() => undefined);
      }
      return this.apiManager.invokeApi('messages.markDialogUnread', {
          parent_peer: monoforumThreadId ?
              this.appPeersManager.getInputPeerById(peerId) :
              undefined,
          peer: monoforumThreadId ?
              this.appPeersManager.getInputDialogPeerById(monoforumThreadId) :
              this.appPeersManager.getInputDialogPeerById(peerId),
          unread
      }).then(() => {
          const pFlags = unread ? {unread} : {};
          this.onUpdateDialogUnreadMark({
              _: 'updateDialogUnreadMark',
              peer: this.appPeersManager.getDialogPeer(peerId),
              saved_peer_id: monoforumThreadId ?
                  this.appPeersManager.getOutputPeer(monoforumThreadId) :
                  undefined,
              pFlags
          });
      });
  }

  async replayOfflineMarkDialogUnread(item) {
      const {peerId, unread, monoforumThreadId} = item.payload;
      await this.apiManager.invokeApi('messages.markDialogUnread', {
          parent_peer: monoforumThreadId ?
              this.appPeersManager.getInputPeerById(peerId) :
              undefined,
          peer: monoforumThreadId ?
              this.appPeersManager.getInputDialogPeerById(monoforumThreadId) :
              this.appPeersManager.getInputDialogPeerById(peerId),
          unread: unread || undefined
      });
  }

  getDialogUnreadMarks({parentPeerId} = {}) {
      return this.apiManager.invokeApiSingle('messages.getDialogUnreadMarks', {
          flags: parentPeerId ? 1 : 0,
          parent_peer: parentPeerId ? this.appPeersManager.getInputPeerById(parentPeerId) : undefined
      }).then((peers) => {
          this.rootScope.dispatchEvent('dialog_unread_marks', {parentPeerId, peers});
          return peers;
      });
  }

  reorderPinnedDialogs({folderId = 0, order, force = true} = {}) {
      if(!Array.isArray(order)) {
          return Promise.reject(makeError('MESSAGE_ID_INVALID'));
      }
      const inputOrder = order.map((item) => {
          if(typeof item === 'number' || typeof item === 'bigint' || item && typeof item.toPeerId === 'function') {
              return this.appPeersManager.getInputDialogPeerById(item);
          }
          if(item && item.folderId !== undefined) {
              return {_: 'inputDialogPeerFolder', folder_id: item.folderId};
          }
          return item;
      });
      return this.apiManager.invokeApi('messages.reorderPinnedDialogs', {
          flags: force ? 1 : 0,
          force: force || undefined,
          folder_id: folderId,
          order: inputOrder
      }).then((result) => {
          if(result && this.dialogsStorage && folderId !== undefined) {
              const localOrder = order
                  .filter((item) => typeof item === 'number' || typeof item === 'bigint' || item && typeof item.toPeerId === 'function')
                  .map((item) => item);
              this.dialogsStorage.handleDialogsPinned(folderId, localOrder);
          }
          this.rootScope.dispatchEvent('pinned_dialogs_reordered', {folderId, order, result});
          return result;
      });
  }

  reorderPinnedSavedDialogs({order, force = true} = {}) {
      if(!Array.isArray(order)) {
          return Promise.reject(makeError('MESSAGE_ID_INVALID'));
      }
      const inputOrder = order.map((item) => this.appPeersManager.getInputDialogPeerById(item));
      return this.apiManager.invokeApi('messages.reorderPinnedSavedDialogs', {
          flags: force ? 1 : 0,
          force: force || undefined,
          order: inputOrder
      }).then((result) => {
          this.rootScope.dispatchEvent('saved_dialogs_reordered', {order, result});
          return result;
      });
  }

  toggleDialogFilterTags(enabled) {
      enabled = !!enabled;
      return this.apiManager.invokeApi('messages.toggleDialogFilterTags', {
          enabled: enabled ? {_: 'boolTrue'} : {_: 'boolFalse'}
      }).then((result) => {
          this.rootScope.dispatchEvent('dialog_filter_tags', {enabled, result});
          return result;
      });
  }

  migrateChecks(migrateFrom, migrateTo) {
      if(!this.getMigration(migrateFrom) && this.appChatsManager.hasChat(migrateTo.toChatId())) {
          const fromChat = this.appChatsManager.getChat(migrateFrom.toChatId());
          if((fromChat === null || fromChat === void 0 ? void 0 : fromChat.migrated_to) && fromChat.migrated_to.channel_id === migrateTo.toChatId()) {
              this.migratedFromTo[migrateFrom] = migrateTo;
              this.migratedToFrom[migrateTo] = migrateFrom;
              this.rootScope.dispatchEvent('dialog_migrate', {migrateFrom, migrateTo});
              this.dialogsStorage.dropDialogWithEvent(migrateFrom);
          }
      }
  }

  getNotifyPeerSettings(peerId, threadId) {
      const inputNotifyPeer = this.appPeersManager.getInputNotifyPeerById({peerId, ignorePeerId: true, threadId});
      return Promise.all([
          this.appNotificationsManager.getNotifyPeerTypeSettings(),
          this.appNotificationsManager.getNotifySettings(inputNotifyPeer)
      ]).then(([_, peerTypeNotifySettings]) => {
          return {
              muted: this.appNotificationsManager.isPeerLocalMuted({peerId, respectType: true, threadId}),
              peerTypeNotifySettings
          };
      });
  }

  setDialogToStateIfMessageIsTop(message) {
      if(this.isMessageIsTopMessage(message)) {
          this.dialogsStorage.setDialogToState(this.getDialogOnly(message.peerId));
      }
  }

  isMessageIsTopMessage(message) {
      const dialog = this.getDialogOnly(message.peerId);
      return dialog && dialog.top_message === message.mid;
  }

  mutePeer(options) {
      if(!(options = this.appNotificationsManager.validatePeerSettings(options))) {
          return;
      }
      const {peerId, muteUntil, threadId} = options;
      const settings = {
          _: 'inputPeerNotifySettings'
      };
      settings.mute_until = muteUntil;
      const peer = this.appPeersManager.getInputPeerById(peerId);
      return this.appNotificationsManager.updateNotifySettings(threadId ? {
          _: 'inputNotifyForumTopic',
          peer,
          top_msg_id: getServerMessageId(threadId)
      } : {
          _: 'inputNotifyPeer',
          peer
      }, settings);
  }

  togglePeerMute({peerId, mute, threadId}) {
      if(mute === undefined) {
          mute = !this.appNotificationsManager.isPeerLocalMuted({peerId, respectType: false, threadId});
      }
      return this.mutePeer({peerId, muteUntil: mute ? MUTE_UNTIL : 0, threadId});
  }

  getDialogUnreadCount(dialog) {
      var _a;
      let unreadCount = dialog.unread_count;
      if(!isForumTopic(dialog) &&
          !isMonoforumDialog(dialog) &&
          this.appPeersManager.isForum(dialog.peerId) &&
          !dialog.pFlags.view_forum_as_messages) {
          const forumUnreadCount = this.dialogsStorage.getForumUnreadCount(dialog.peerId);
          if(forumUnreadCount instanceof Promise) {
              unreadCount = 0;
          }
          else {
              unreadCount = forumUnreadCount.count;
          }
      }
      return unreadCount || +!!((_a = dialog.pFlags) === null || _a === void 0 ? void 0 : _a.unread_mark);
  }

  isDialogUnread(dialog) {
      return !isSavedDialog(dialog) && !!this.getDialogUnreadCount(dialog);
  }
}
