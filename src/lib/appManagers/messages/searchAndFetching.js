import deferredPromise from '@helpers/cancellablePromise';
import assumeType from '@helpers/assumeType';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import filterMessagesByInputFilter from '@appManagers/utils/messages/filterMessagesByInputFilter';
import noop from '@helpers/noop';
import pause from '@helpers/schedulers/pause';
import callbackify from '@helpers/callbackify';
import isLegacyMessageId from '@appManagers/utils/messageId/isLegacyMessageId';
import getHistoryStorageKey, {getSearchStorageFilterKey} from '@appManagers/utils/messages/getHistoryStorageKey';
import getSearchType from '@appManagers/utils/messages/getSearchType';
import callbackifyAll from '@helpers/callbackifyAll';
import makeError from '@helpers/makeError';
import {HistoryType, GLOBAL_HISTORY_PEER_ID, processLocalPtsUpdate} from '@appManagers/messages/shared';
import {getLocalCacheDb} from '@/ugram/storage/localCacheDb';
import {readCachedMessagesPage} from '@/ugram/storage/localCacheHydrator';
import {
  computeSearchCountersFromMessages,
  executeLocalCacheMessageSearch,
  matchesLocalSearch
} from '@/ugram/storage/localSearch';
import {isOfflineError} from '@lib/mtproto/offlineError';
import {buildLocalCalendarResult} from '@/backends/telegram/storage/messageSearch';
import {telegramRecordCodec} from '@/backends/telegram/storage/recordCodec';

function invokeScheduledMessagesAction(manager, method, peerId, mids) {
  mids = (mids || []).filter((mid) => mid !== undefined && mid !== null);
  if(!mids.length) {
    return Promise.resolve();
  }
  return manager.apiManager.invokeApi(method, {
    peer: manager.appPeersManager.getInputPeerById(peerId),
    id: mids.map((mid) => getServerMessageId(mid))
  }).then((updates) => {
    manager.apiUpdatesManager.processUpdateMessage(updates);
    return updates;
  });
}

export class MessagesSearchAndFetchingMixin {
  getSearchStorage(options) {
      var _a, _b, _c, _d;
      var _e, _f, _g, _h, _j, _k;
      const o = Object.assign(Object.assign({}, options), {type: 'search'});
      if(getSearchType(options) === 'uncached') {
          const historyStorage = this.createHistoryStorage(o);
          return historyStorage;
      }
      const filter = getSearchStorageFilterKey(o);
      const key = getHistoryStorageKey(o);
      let searchStorage;
      if(options.isCacheableSearch) {
          searchStorage = (_a = (_e = this.searchesStorage)[key]) !== null && _a !== void 0 ? _a : (_e[key] = this.createHistoryStorage(o));
      }
      else {
          searchStorage = (_d = (_k = ((_c = (_h = ((_b = (_f = this.searchesStorage)[_g = options.peerId]) !== null && _b !== void 0 ? _b : (_f[_g] = {})))[_j = options.threadId || options.monoforumThreadId]) !== null && _c !== void 0 ? _c : (_h[_j] = {})))[filter]) !== null && _d !== void 0 ? _d : (_k[filter] = this.createHistoryStorage(o));
      }
      if(options.isCacheableSearch) { // * don't update messages list if it's a global search
      }
      else if(!searchStorage.onMidInsertion) {
          // * the slices a request brings are marked in mergeHistoryResult: overriding history.insertSlice
          // * does nothing, the mirroring proxy around history keeps the method it first handed out
          searchStorage.filterMessages = (messages) => {
              return filterMessagesByInputFilter({
                  inputFilter: options.inputFilter._,
                  limit: messages.length,
                  messages,
                  savedReaction: options.savedReaction
              });
          };
          searchStorage.filterMessage = (message) => {
              return !!searchStorage.filterMessages([message]).length;
          };
          searchStorage.onMidInsertion = (mid) => {
              var _a;
              const context = this.getReferenceContext(options.peerId, mid);
              ((_a = context.searchStorages) !== null && _a !== void 0 ? _a : (context.searchStorages = new Set())).add(searchStorage);
          };
      }
      return searchStorage;
  }

  async collectLocalPeerMessages(peerId, threadId) {
      const accountNumber = typeof this.getAccountNumber === 'function' ? this.getAccountNumber() : 1;
      const [cachedMessages, preservedMessages] = await Promise.all([
          readCachedMessagesPage({accountNumber, peerId, threadId, limit: 2000}).catch(() => []),
          this.appUgramManager?.getPreservedMessages?.(peerId).catch(() => []) ?? Promise.resolve([])
      ]);
      const byMid = new Map();
      const storage = this.getHistoryMessagesStorage?.(peerId);
      if(storage) {
          for(const msg of storage.values()) {
              if(msg && msg._ !== 'messageEmpty') {
                  byMid.set(msg.mid ?? msg.id, msg);
              }
          }
      }
      for(const msg of cachedMessages) {
          const mid = msg?.mid ?? msg?.id;
          if(mid !== undefined && !byMid.has(mid)) {
              byMid.set(mid, msg);
          }
      }
      for(const msg of preservedMessages) {
          const mid = msg?.mid ?? msg?.id;
          if(mid !== undefined && !byMid.has(mid)) {
              byMid.set(mid, msg);
          }
      }
      return Array.from(byMid.values());
  }

  async searchLocalMessages(options = {}) {
      const {
          peerId,
          threadId,
          fromPeerId,
          inputFilter,
          savedReaction,
          query,
          minDate,
          maxDate,
          offsetId = 0,
          limit = 30
      } = options;
      const accountNumber = typeof this.getAccountNumber === 'function' ? this.getAccountNumber() : 1;
      const isForum = !!this.appPeersManager?.isForum?.(peerId);
      const isBotforum = !!this.appPeersManager?.isBotforum?.(peerId);
      const matchOptions = {
          peerId,
          threadId,
          fromPeerId,
          inputFilter,
          savedReaction,
          query,
          minDate,
          maxDate,
          isForum,
          isBotforum
      };
      const byKey = new Map();
      const addMatched = (msg) => {
          if(!msg || msg._ === 'messageEmpty') return;
          const mid = msg.mid ?? msg.id;
          if(mid === undefined || mid === null) return;
          const msgPeerId = msg.peerId ?? peerId;
          const key = `${msgPeerId}_${mid}`;
          if(byKey.has(key)) return;
          if(matchesLocalSearch(msg, matchOptions, telegramRecordCodec)) {
              byKey.set(key, msg);
          }
      };

      const db = getLocalCacheDb(accountNumber, {codec: telegramRecordCodec});
      const [idbResult, preservedMessages] = await Promise.all([
          executeLocalCacheMessageSearch(db, {
              peerId,
              threadId,
              fromPeerId,
              inputFilter,
              savedReaction,
              query,
              minDate,
              maxDate,
              offsetId: 0,
              limit: 500
          }).catch(() => ({messages: [], totalCount: 0, hasMore: false})),
          peerId ? (this.appUgramManager?.getPreservedMessages?.(peerId).catch(() => []) ?? Promise.resolve([])) : Promise.resolve([])
      ]);

      for(const msg of (idbResult?.messages || [])) {
          addMatched(msg);
      }
      if(peerId) {
          const storage = this.getHistoryMessagesStorage?.(peerId);
          if(storage) {
              for(const msg of storage.values()) {
                  addMatched(msg);
              }
          }
      }
      for(const msg of (preservedMessages || [])) {
          addMatched(msg);
      }

      const allMatched = Array.from(byKey.values());
      allMatched.sort((a, b) => ((b.date || 0) - (a.date || 0)) || (Number(b.mid ?? b.id ?? 0) - Number(a.mid ?? a.id ?? 0)));
      const filtered = offsetId ?
          allMatched.filter((msg) => Number(msg.mid ?? msg.id ?? 0) < Number(offsetId)) :
          allMatched;
      const page = filtered.slice(0, limit);
      return {
          messages: page,
          history: page.map((msg) => msg.mid ?? msg.id),
          count: allMatched.length,
          isEnd: {top: filtered.length <= page.length, bottom: !offsetId},
          fromLocalDb: true
      };
  }

  async mergeLocalSearchResults(options, baseResult) {
      const query = typeof options?.query === 'string' ? options.query.trim() : '';
      if(!query || options.offsetId) {
          return baseResult;
      }
      const localResult = await this.searchLocalMessages({
          peerId: options.peerId || undefined,
          threadId: options.threadId,
          fromPeerId: options.fromPeerId,
          inputFilter: options.inputFilter,
          savedReaction: options.savedReaction,
          query,
          minDate: options.minDate,
          maxDate: options.maxDate,
          offsetId: 0,
          limit: options.limit || 30
      }).catch(() => null);
      if(!localResult?.messages?.length) {
          return baseResult;
      }
      const existingMessages = Array.isArray(baseResult.messages) ? baseResult.messages : [];
      const seen = new Set(existingMessages.map((m) => `${m.peerId ?? options.peerId}_${m.mid ?? m.id}`));
      const extra = [];
      for(const localMsg of localResult.messages) {
          const msgPeerId = localMsg.peerId ?? options.peerId;
          const mid = localMsg.mid ?? localMsg.id;
          const key = `${msgPeerId}_${mid}`;
          if(!seen.has(key)) {
              seen.add(key);
              extra.push(localMsg);
          }
      }
      if(!extra.length) {
          return baseResult;
      }
      const merged = [...existingMessages, ...extra].sort((a, b) =>
          ((b.date || 0) - (a.date || 0)) || (Number(b.mid ?? b.id ?? 0) - Number(a.mid ?? a.id ?? 0))
      );
      return {
          ...baseResult,
          messages: merged,
          history: merged.map((m) => m.mid ?? m.id),
          count: Math.max(baseResult.count || 0, merged.length)
      };
  }

  async computeLocalSearchCounters(peerId, filters, threadId) {
      const messages = await this.collectLocalPeerMessages(peerId, threadId);
      const isForum = !!this.appPeersManager?.isForum?.(peerId);
      const isBotforum = !!this.appPeersManager?.isBotforum?.(peerId);
      return computeSearchCountersFromMessages(messages, filters, {threadId, isForum, isBotforum}, telegramRecordCodec);
  }

  async computeLocalSearchCalendar({peerId, filter, offsetDate = 0, threadId, savedPeerId}) {
      const effectiveThreadId = savedPeerId || threadId;
      const messages = await this.collectLocalPeerMessages(peerId, effectiveThreadId);
      const isForum = !!this.appPeersManager?.isForum?.(peerId);
      const isBotforum = !!this.appPeersManager?.isBotforum?.(peerId);
      const matched = messages.filter((msg) => matchesLocalSearch(msg, {
          peerId,
          threadId: effectiveThreadId,
          inputFilter: filter,
          isForum,
          isBotforum
      }, telegramRecordCodec));
      return buildLocalCalendarResult(matched, {offsetDate});
  }

  async getSearchCounters(peerId, filters, canCache = true, threadId) {
      peerId = this.appPeersManager.getPeerMigratedTo(peerId) || peerId;
      if(await this.appPeersManager.isPeerRestricted(peerId)) {
          return Promise.resolve(filters.map((filter) => {
              return {
                  _: 'messages.searchCounter',
                  pFlags: {},
                  filter: filter,
                  count: 0
              };
          }));
      }
      if(this.apiManager?.isOffline?.()) {
          return this.computeLocalSearchCounters(peerId, filters, threadId);
      }
      const historyType = this.getHistoryType(peerId, {threadId});
      const migration = this.getMigration(peerId);
      const method = 'messages.getSearchCounters';
      const getCounters = (params, options) => canCache ?
          this.apiManager.invokeApiCacheable(method, params, options) :
          this.apiManager.invokeApi(method, params, options);
      const result = getCounters({
          peer: this.appPeersManager.getInputPeerById(peerId),
          filters,
          top_msg_id: threadId && historyType !== HistoryType.Saved ? getServerMessageId(threadId) : undefined,
          saved_peer_id: historyType === HistoryType.Saved ? this.appPeersManager.getInputPeerById(threadId) : undefined
      }, {cacheSeconds: 60e3, failIfOffline: true});
      const onError = (error) => {
          if(isOfflineError(error)) {
              return this.computeLocalSearchCounters(peerId, filters, threadId);
          }
          throw error;
      };
      if(migration) {
          const legacyResult = getCounters({
              peer: this.appPeersManager.getInputPeerById(migration.prev),
              filters
          }, {failIfOffline: true});
          return Promise.all([result, legacyResult]).then(([searchCounters, legacySearchCounters]) => {
              const out = searchCounters.map((searchCounter, idx) => {
                  return Object.assign(Object.assign({}, searchCounter), {count: searchCounter.count + legacySearchCounters[idx].count});
              });
              return out;
          }, onError);
      }
      return result.catch(onError);
  }

  getSearchResultsCalendar({peerId, filter = {_: 'inputMessagesFilterEmpty'}, offsetId = 0, offsetDate = 0, threadId, savedPeerId}) {
      if(this.apiManager?.isOffline?.()) {
          return this.computeLocalSearchCalendar({peerId, filter, offsetDate, threadId, savedPeerId});
      }
      return this.apiManager.invokeApiSingleProcess({
          method: 'messages.getSearchResultsCalendar',
          params: {
              peer: this.appPeersManager.getInputPeerById(peerId),
              saved_peer_id: (savedPeerId || threadId) ? this.appPeersManager.getInputPeerById(savedPeerId || threadId) : undefined,
              filter,
              offset_id: getServerMessageId(offsetId),
              offset_date: offsetDate
          },
          options: {failIfOffline: true},
          processResult: (result) => {
              this.appPeersManager.saveApiPeers(result);
              this.saveMessages(result.messages);
              return result;
          },
          processError: (error) => {
              if(isOfflineError(error)) {
                  return this.computeLocalSearchCalendar({peerId, filter, offsetDate, threadId, savedPeerId});
              }
              throw error;
          }
      });
  }

  getSearchResultsPositions({peerId, filter = {_: 'inputMessagesFilterEmpty'}, offsetId = 0, limit = 1000, savedPeerId}) {
      return this.apiManager.invokeApiSingle('messages.getSearchResultsPositions', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          saved_peer_id: savedPeerId ? this.appPeersManager.getInputPeerById(savedPeerId) : undefined,
          filter,
          offset_id: getServerMessageId(offsetId),
          limit
      }).then((result) => {
          this.rootScope.dispatchEvent('message_search_positions', {peerId, result});
          return result;
      });
  }

  searchSentMedia({query = '', filter = {_: 'inputMessagesFilterEmpty'}, limit = 50} = {}) {
      return this.apiManager.invokeApiSingleProcess({
          method: 'messages.searchSentMedia',
          params: {q: query, filter, limit},
          processResult: (result) => {
              this.saveApiResult(result);
              return result;
          }
      });
  }

  filterMessagesByInputFilterFromStorage(inputFilter, history, storage, limit) {
      const _storage = this.getMessagesStorage(storage);
      return filterMessagesByInputFilter({inputFilter, messages: history.map((mid) => _storage.get(mid)), limit});
  }

  checkSearchPostsFlood(query) {
      return this.apiManager.invokeApiSingle('channels.checkSearchPostsFlood', {query});
  }

  fetchSingleMessages() {
      var _a;
      return (_a = this.fetchSingleMessagesPromise) !== null && _a !== void 0 ? _a : (this.fetchSingleMessagesPromise = pause(0).then(() => {
          const requestPromises = [];
          for(const [peerId, map] of this.needSingleMessages) {
              const mids = [...map.keys()];
              const msgIds = mids.map((mid) => {
                  return {
                      _: 'inputMessageID',
                      id: getServerMessageId(mid)
                  };
              });
              let promise;
              const channelId = this.appPeersManager.isChannel(peerId) ? peerId.toChatId() : undefined;
              if(channelId) {
                  promise = this.apiManager.invokeApiSingle('channels.getMessages', {
                      channel: this.appChatsManager.getChannelInput(channelId),
                      id: msgIds
                  }, {failIfOffline: true});
              }
              else {
                  promise = this.apiManager.invokeApiSingle('messages.getMessages', {
                      id: msgIds
                  }, {failIfOffline: true});
              }
              const after = promise.then((getMessagesResult) => {
                  assumeType(getMessagesResult);
                  this.saveApiResult(getMessagesResult);
                  const {messages} = getMessagesResult;
                  for(let i = 0; i < messages.length; ++i) {
                      const message = messages[i];
                      if(!message) {
                          continue;
                      }
                      const mid = this.appMessagesIdsManager.generateMessageId(message.id, channelId);
                      const promise = map.get(mid);
                      promise.resolve(message);
                      map.delete(mid);
                  }
                  if(map.size) {
                      for(const [mid, promise] of map) {
                          const deletedPeerId = peerId.isAnyChat() && isLegacyMessageId(mid) ? GLOBAL_HISTORY_PEER_ID : peerId;
                          this.deletedMessages.add(`${deletedPeerId}_${mid}`);
                          promise.resolve(this.generateEmptyMessage(mid));
                      }
                  }
              }, (error) => {
                  for(const [, promise] of map) {
                      promise.reject(error);
                  }
              }).finally(() => {
                  this.rootScope.dispatchEvent('messages_downloaded', {peerId, mids});
              });
              requestPromises.push(after);
          }
          this.needSingleMessages.clear();
          return Promise.all(requestPromises).then(noop, noop).then(() => {
              this.fetchSingleMessagesPromise = undefined;
              if(this.needSingleMessages.size)
                  this.fetchSingleMessages();
          });
      }));
  }

  reloadMessage(peerId, mid, overwrite) {
      const originalPeerId = peerId;
      let message = this.getMessageByPeer(peerId, mid);
      if(this.isEphemeralMessage(message) || this.isEphemeralMessageId(mid)) {
          this.rootScope.dispatchEvent('messages_downloaded', {peerId, mids: [mid]});
          return message;
      }
      if(peerId.isAnyChat() && isLegacyMessageId(mid)) {
          peerId = GLOBAL_HISTORY_PEER_ID;
      }
      message = this.getMessageByPeer(peerId, mid);
      if(this.deletedMessages.has(`${peerId}_${mid}`) || (message && (!overwrite || this.apiManager?.isOffline?.()))) {
          this.rootScope.dispatchEvent('messages_downloaded', {peerId, mids: [mid]});
          return message;
      }
      const enqueueNetworkFetch = () => {
          if(this.apiManager?.isOffline?.()) {
              const err = makeError('OFFLINE');
              err.handled = true;
              return Promise.reject(err);
          }
          let map = this.needSingleMessages.get(peerId);
          if(!map) {
              this.needSingleMessages.set(peerId, map = new Map());
          }
          let promise = map.get(mid);
          if(promise) {
              return promise;
          }
          promise = deferredPromise();
          map.set(mid, promise);
          this.fetchSingleMessages();
          return promise;
      };
      const lookupLocal = async() => {
          const isOffline = !!this.apiManager?.isOffline?.();
          if(!overwrite || isOffline) {
              try {
                  const accountNumber = typeof this.getAccountNumber === 'function' ? this.getAccountNumber() : 1;
                  const db = getLocalCacheDb(accountNumber, {codec: telegramRecordCodec});
                  await db.ensureSchemaVersion();
                  const cachedRow = (await db.get('messages', `${originalPeerId}:${mid}`)) ||
                      (peerId !== originalPeerId ? await db.get('messages', `${peerId}:${mid}`) : undefined);
                  if(cachedRow?.payload) {
                      const storage = this.getHistoryMessagesStorage(cachedRow.payload.peerId ?? originalPeerId);
                      this.setMessageToStorage(storage, cachedRow.payload);
                      this.rootScope.dispatchEvent('messages_downloaded', {peerId, mids: [mid]});
                      return cachedRow.payload;
                  }
              } catch(_err) {}
              try {
                  const preserved = await this.appUgramManager?.getPreservedMessage?.(originalPeerId, mid);
                  if(preserved) {
                      const storage = this.getHistoryMessagesStorage(preserved.peerId ?? originalPeerId);
                      this.setMessageToStorage(storage, preserved);
                      this.rootScope.dispatchEvent('messages_downloaded', {peerId, mids: [mid]});
                      return preserved;
                  }
              } catch(_err) {}
          }
          return enqueueNetworkFetch();
      };
      return lookupLocal();
  }

  reloadMessages(peerId, mid, overwrite) {
      return callbackifyAll(mid.map((mid) => {
          return this.reloadMessage(peerId, mid, overwrite);
      }), (messages) => messages);
  }

  getExtendedMedia(peerId, mids) {
      mids = mids.filter((mid) => (!this.isEphemeralMessageId(mid) &&
          !this.isEphemeralMessage(this.getMessageByPeer(peerId, mid))));
      if(!mids.length) {
          return Promise.resolve([]);
      }
      let map = this.extendedMedia.get(peerId);
      if(!map) {
          this.extendedMedia.set(peerId, map = new Map());
      }
      const deferred = deferredPromise();
      const toRequest = [];
      const promises = mids.map((mid) => {
          let promise = map.get(mid);
          if(!promise) {
              map.set(mid, promise = deferred);
              toRequest.push(mid);
              promise.then(() => {
                  map.delete(mid);
                  if(!map.size && this.extendedMedia.get(peerId) === map) {
                      this.extendedMedia.delete(peerId);
                  }
              });
          }
          return promise;
      });
      if(!toRequest.length) {
          deferred.resolve();
      }
      else {
          this.apiManager.invokeApi('messages.getExtendedMedia', {
              peer: this.appPeersManager.getInputPeerById(peerId),
              id: toRequest.map((mid) => getServerMessageId(mid))
          }).then((updates) => {
              this.apiUpdatesManager.processUpdateMessage(updates);
              deferred.resolve();
          });
      }
      return Promise.all(promises);
  }

  clearMessageReplyTo(message) {
      let cleared = false;
      if(!message)
          return cleared;
      message = this.getMessageByPeerOrFromLogs(message.peerId, message.mid); // message can come from other thread
      if(!message || message.reply_to.reply_to_msg_deleted)
          return cleared;
      this.modifyMessage(message, (message) => {
          message.reply_to.reply_to_msg_deleted = true;
      }, this.getHistoryMessagesStorage(message.peerId), true); // * mirror it
      cleared = true;
      return cleared;
  }

  fetchMessageReplyTo(message) {
      if(!message)
          return this.generateEmptyMessage(0);
      message = this.getMessageByPeerOrFromLogs(message.peerId, message.mid); // message can come from other thread
      if(!(message === null || message === void 0 ? void 0 : message.reply_to))
          return this.generateEmptyMessage(0);
      const replyTo = message.reply_to;
      if(replyTo._ === 'messageReplyStoryHeader') {
          const result = this.appStoriesManager.getStoryById(this.appPeersManager.getPeerId(replyTo.peer), replyTo.story_id);
          return callbackify(result, (story) => {
              // if(!story) {
              //   this.clearMessageReplyTo(message);
              // }
              return story;
          });
      }
      if(replyTo.pFlags.reply_to_ephemeral) {
          const originalMessage = this.getMessageByPeer(message.peerId, message.reply_to_mid);
          if(!originalMessage && this.clearMessageReplyTo(message)) {
              this.dispatchMessageEditEvent(message, this.getHistoryMessagesStorage(message.peerId).key);
          }
          return originalMessage;
      }
      const replyToPeerId = replyTo.reply_to_peer_id ? this.appPeersManager.getPeerId(replyTo.reply_to_peer_id) : message.peerId;
      const result = this.reloadMessage(replyToPeerId, message.reply_to_mid);
      return callbackify(result, (originalMessage) => {
          if(!originalMessage) { // ! break the infinite loop
              this.clearMessageReplyTo(message);
          }
          if(message._ === 'messageService' && result instanceof Promise) {
              const peerId = message.peerId;
              this.rootScope.dispatchEvent('message_edit', {
                  storageKey: `${peerId}_history`,
                  peerId: peerId,
                  mid: message.mid,
                  message
              });
              if(this.isMessageIsTopMessage(message)) {
                  this.rootScope.dispatchEvent('dialogs_multiupdate', new Map([[peerId, {dialog: this.getDialogOnly(peerId)}]]));
              }
          }
          return originalMessage;
      });
  }

  hidePinnedMessages(peerId) {
      return Promise.all([
          this.appStateManager.getState(),
          this.getPinnedMessage(peerId)
      ])
          .then(([state, pinned]) => {
          state.hiddenPinnedMessages[peerId] = pinned.maxId;
          this.appStateManager.pushToState('hiddenPinnedMessages', state.hiddenPinnedMessages);
          this.rootScope.dispatchEvent('peer_pinned_hidden', {peerId, maxId: pinned.maxId});
      });
  }

  getPinnedMessagesKey(peerId, threadId) {
      return peerId + (threadId ? '_' + threadId : '');
  }

  getPinnedMessage(peerId, threadId) {
      var _a;
      var _b, _c;
      const p = (_a = (_b = this.pinnedMessages)[_c = this.getPinnedMessagesKey(peerId, threadId)]) !== null && _a !== void 0 ? _a : (_b[_c] = {});
      if(p.promise)
          return p.promise;
      else if(p.maxId)
          return Promise.resolve(p);
      return p.promise = Promise.resolve(this.getHistory({
          peerId,
          inputFilter: {_: 'inputMessagesFilterPinned'},
          offsetId: 0,
          limit: 1,
          threadId
      })).then((result) => {
          p.count = result.count;
          p.maxId = result.history[0];
          return p;
      }).finally(() => {
          delete p.promise;
      });
  }

  getPinnedMessagesCount(peerId, threadId) {
      var _a;
      return (_a = this.pinnedMessages[this.getPinnedMessagesKey(peerId, threadId)]) === null || _a === void 0 ? void 0 : _a.count;
  }

  getPinnedMessagesMaxId(peerId, threadId) {
      var _a;
      return (_a = this.pinnedMessages[this.getPinnedMessagesKey(peerId, threadId)]) === null || _a === void 0 ? void 0 : _a.maxId;
  }

  updatePinnedMessage(peerId, mid, unpin, silent, pm_oneside) {
      if(this.isEphemeralMessageId(mid) ||
          this.isEphemeralMessage(this.getMessageByPeer(peerId, mid))) {
          return Promise.resolve();
      }
      return this.apiManager.invokeApi('messages.updatePinnedMessage', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          unpin,
          silent,
          pm_oneside,
          id: getServerMessageId(mid)
      }).then((updates) => {
          // this.log('pinned updates:', updates);
          this.apiUpdatesManager.processUpdateMessage(updates);
      });
  }

  unpinAllMessages(peerId) {
      return this.apiManager.invokeApiSingle('messages.unpinAllMessages', {
          peer: this.appPeersManager.getInputPeerById(peerId)
      }).then((affectedHistory) => {
          processLocalPtsUpdate(this.apiUpdatesManager, affectedHistory);
          if(!affectedHistory.offset) {
              const storage = this.getHistoryMessagesStorage(peerId);
              storage.forEach((message) => {
                  if(message.pFlags.pinned) {
                      delete message.pFlags.pinned;
                  }
              });
              this.rootScope.dispatchEvent('peer_pinned_messages', {peerId, unpinAll: true});
              delete this.pinnedMessages[this.getPinnedMessagesKey(peerId)];
              return true;
          }
          return this.unpinAllMessages(peerId);
      });
  }

  resetPinnedMessagesCache(peerId, mids, pinned) {
      var _a;
      delete this.pinnedMessages[this.getPinnedMessagesKey(peerId)];
      // Also drop the cached `inputMessagesFilterPinned` search storages
      // for this peer. Otherwise a subsequent `getHistory({inputFilter: pinned})`
      // returns the stale pre-update slice, leaving the plate showing a
      // now-unpinned message.
      const peerSearches = this.searchesStorage[peerId];
      if(peerSearches) {
          for(const threadKey in peerSearches) {
              (_a = peerSearches[threadKey]) === null || _a === void 0 ? true : delete _a.inputMessagesFilterPinned;
          }
      }
      this.appStateManager.getState().then((state) => {
          delete state.hiddenPinnedMessages[peerId];
          this.appStateManager.pushToState('hiddenPinnedMessages', state.hiddenPinnedMessages);
          this.rootScope.dispatchEvent('peer_pinned_messages', {peerId, mids, pinned});
      });
  }

  getScheduledMessagesStorage(peerId) {
      var _a;
      var _b;
      return (_a = (_b = this.scheduledMessagesStorage)[peerId]) !== null && _a !== void 0 ? _a : (_b[peerId] = this.createMessageStorage(peerId, 'scheduled'));
  }

  getScheduledMessageByPeer(peerId, mid) {
      return this.getMessageFromStorage(this.getScheduledMessagesStorage(peerId), mid);
  }

  listScheduled({peerId, messageIds, cachedOnly}) {
      if(messageIds) {
          return messageIds.map((id) => this.getScheduledMessageByPeer(peerId, id));
      }
      const storage = this.getScheduledMessagesStorage(peerId);
      if(cachedOnly) return [...storage.keys()];
      return this.getScheduledMessages(peerId);
  }

  getScheduledMessages(peerId, mids) {
      if(mids !== undefined) return this.getScheduledMessagesByIds(peerId, mids);
      const storage = this.getScheduledMessagesStorage(peerId);
      if(storage.size || this.appPeersManager.isMonoforum(peerId)) {
          return [...storage.keys()];
      }
      return this.fetchScheduledMessages(peerId);
  }

  async fetchScheduledMessages(peerId) {
      if(!(await this.canSendToPeer(peerId)))
          return [];
      return this.apiManager.invokeApiSingle('messages.getScheduledHistory', {
          peer: this.appPeersManager.getInputPeerById(peerId),
          hash: ''
      }).then((historyResult) => {
          if(historyResult._ !== 'messages.messagesNotModified') {
              this.appUsersManager.saveApiUsers(historyResult.users);
              this.appChatsManager.saveApiChats(historyResult.chats);
              const storage = this.getScheduledMessagesStorage(peerId);
              this.saveMessages(historyResult.messages, {storage, isScheduled: true});
              return [...storage.keys()];
          }
          return [];
      });
  }

  getScheduledMessagesByIds(peerId, mids) {
      mids = (mids || []).filter((mid) => mid !== undefined && mid !== null);
      if(!mids.length) {
          return Promise.resolve({
              _: 'messages.messages',
              messages: [],
              chats: [],
              users: []
          });
      }
      return this.apiManager.invokeApiSingleProcess({
          method: 'messages.getScheduledMessages',
          params: {
              peer: this.appPeersManager.getInputPeerById(peerId),
              id: mids.map((mid) => getServerMessageId(mid))
          },
          processResult: (result) => {
              this.appUsersManager.saveApiUsers(result.users);
              this.appChatsManager.saveApiChats(result.chats);
              const storage = this.getScheduledMessagesStorage(peerId);
              this.saveMessages(result.messages, {storage, isScheduled: true});
              return result;
          }
      });
  }

  sendScheduledMessages(peerId, mids) {
      return invokeScheduledMessagesAction(this, 'messages.sendScheduledMessages', peerId, mids);
  }

  deleteScheduledMessages(peerId, mids) {
      return invokeScheduledMessagesAction(this, 'messages.deleteScheduledMessages', peerId, mids);
  }
}
