import getHistoryStorageKey from '@appManagers/utils/messages/getHistoryStorageKey';
import DEBUG from '@config/debug';
import SlicedArray, {SliceEnd} from '@helpers/slicedArray';
import {NULL_PEER_ID, TEST_NO_SAVED, MESSAGES_ALBUM_MAX_SIZE} from '@appManagers/constants';
import copy from '@helpers/object/copy';
import forEachReverse from '@helpers/array/forEachReverse';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import makeError from '@helpers/makeError';
import getMessageThreadId from '@appManagers/utils/messages/getMessageThreadId';
import {joinDeepPath} from '@helpers/object/setDeepProperty';
import insertInDescendSortedArray from '@helpers/array/insertInDescendSortedArray';
import getSearchType from '@/backends/shared/messages/getSearchType';
import createObservedState, {wrapObject} from '@helpers/createObservedState';
import createHistoryStorage, {createHistoryStorageSearchSlicedArray} from '@/backends/shared/messages/createHistoryStorage';
import {isTempId} from '@appManagers/utils/messages/isTempId';
import isObject from '@helpers/object/isObject';
import {mergePreservedHistory} from '@/backends/shared/features/messageHistory';
import {passHistoryStorageProperties, HistoryType, FETCH_TARGETED_MESSAGE} from '@appManagers/messages/shared';
import {readCachedMessagesPage, searchCachedMessages} from '@/ugram/storage/localCacheHydrator';
import {isOfflineError} from '@lib/mtproto/offlineError';
import {runOfflineMessageSearch} from '@/backends/telegram/storage/messageSearch';

function createEmptyHistoryResult(historyStorage) {
  const first = historyStorage.history.first;
  first.setEnd(SliceEnd.Both);
  const slice = first.slice(0, 0);
  slice.setEnd(SliceEnd.Both);
  return {
    count: 0,
    history: Array.from(slice),
    isEnd: slice.getEnds(),
    offsetIdOffset: 0
  };
}

export class MessagesHistoryMixin {
  toggleHistoryKeySubscription(historyKey, subscribe) {
      if(!historyKey) {
          return;
      }
      const previous = this.historyMaxIdSubscribed.get(historyKey) || 0;
      if(subscribe) {
          this.historyMaxIdSubscribed.set(historyKey, previous + 1);
      }
      else {
          if(previous) {
              if(previous === 1)
                  this.historyMaxIdSubscribed.delete(historyKey);
              this.historyMaxIdSubscribed.set(historyKey, previous - 1);
          }
          if(!this.historyMaxIdSubscribed.get(historyKey)) {
              delete this.searchesStorage[historyKey];
          }
      }
  }

  getDetailsForChannelJoinedService(peerId, historyStorage, slice) {
      if(peerId.isUser() || historyStorage.channelJoinedMid) {
          return;
      }
      const chatId = peerId.toChatId();
      const chat = this.appChatsManager.getChat(chatId);
      const date = chat === null || chat === void 0 ? void 0 : chat.date;
      if(!date || !this.appChatsManager.isInChat(chatId) || !chat.pFlags.broadcast) {
          return;
      }
      const slices = slice ? [slice] : historyStorage.history.slices;
      for(const slice of slices) {
          let newerMessage, olderMessage;
          for(const mid of slice) {
              const message = this.getMessageByPeer(peerId, mid);
              if(!message) {
                  this.log.error('no message from historyStorage?', peerId, historyStorage, slice, mid);
                  debugger;
                  continue;
              }
              if(message.date >= date) {
                  newerMessage = message;
              }
              else {
                  olderMessage = message;
                  break;
              }
          }
          const isNewerGood = newerMessage || slice.isEnd(SliceEnd.Bottom);
          const isOlderGood = olderMessage || slice.isEnd(SliceEnd.Top);
          if(isNewerGood && isOlderGood) {
              return {
                  date,
                  slice,
                  newerMessage,
                  olderMessage
              };
          }
      }
  }

  insertChannelJoinedService(peerId, historyStorage, _slice) {
      const details = this.getDetailsForChannelJoinedService(peerId, historyStorage, _slice);
      if(!details) {
          return false;
      }
      const {date, slice, newerMessage, olderMessage} = details;
      const mid = this.generateTempMessageId(peerId, (olderMessage === null || olderMessage === void 0 ? void 0 : olderMessage.mid) || newerMessage.mid - 1);
      this.log('will insert channel joined', peerId, mid, newerMessage === null || newerMessage === void 0 ? void 0 : newerMessage.mid, olderMessage === null || olderMessage === void 0 ? void 0 : olderMessage.mid, slice);
      const message = {
          _: 'messageService',
          pFlags: {
              is_single: true,
              out: true
          },
          id: mid,
          date,
          from_id: {_: 'peerUser', user_id: NULL_PEER_ID},
          peer_id: this.appPeersManager.getOutputPeer(peerId),
          action: {
              _: 'messageActionChannelJoined'
          }
      };
      this.saveMessages([message], {isOutgoing: true});
      // const insertSlice = historyStorage.originalInsertSlice || historyStorage.history.insertSlice.bind(historyStorage.history);
      // insertSlice([newerMessage?.mid, message.mid, olderMessage?.mid].filter(Boolean));
      insertInDescendSortedArray(slice, mid);
      historyStorage._maxId = Math.max(historyStorage.maxId, message.mid);
      historyStorage.channelJoinedMid = message.mid;
      if(historyStorage.originalInsertSlice) {
          historyStorage.history.insertSlice = historyStorage.originalInsertSlice;
          delete historyStorage.originalInsertSlice;
      }
      const dialog = this.getDialogOnly(peerId);
      if(dialog && dialog.top_message < message.mid) {
          this.setDialogTopMessage(message, dialog);
      }
      this.handleNewMessage(message);
      return true;
  }

  processNewHistoryStorage(peerId, historyStorage) {
      if(this.appPeersManager.isBroadcast(peerId) && !historyStorage.originalInsertSlice) {
          historyStorage.originalInsertSlice = historyStorage.history.insertSlice.bind(historyStorage.history);
          historyStorage.history.insertSlice = (...args) => {
              const slice = historyStorage.originalInsertSlice(...args);
              if(slice) {
                  this.insertChannelJoinedService(peerId, historyStorage, slice);
              }
              return slice;
          };
      }
      return historyStorage;
  }

  createHistoryStorage(options) {
      const historyStorage = createHistoryStorage(getHistoryStorageKey(options));
      if(options.searchType === 'uncached') {
          return historyStorage;
      }
      if(options.isCacheableSearch && options.searchType === 'cached') {
          historyStorage.searchHistory = createHistoryStorageSearchSlicedArray();
      }
      else {
          historyStorage.history = new SlicedArray();
      }
      // * using proxy to catch only outside calls
      let ignoreSliceCalls = false;
      const observeKey = historyStorage.searchHistory ? 'searchHistory' : 'history';
      const observed = createObservedState(historyStorage, {
          onSet: ({prop, value, oldValue, state}) => {
              if(!passHistoryStorageProperties.has(prop)) {
                  return;
              }
              MTProtoMessagePort.getInstance().invokeVoid('mirror', {
                  name: 'historyStorage',
                  key: joinDeepPath(prop === 'key' ? oldValue : historyStorage.key, prop),
                  value,
                  accountNumber: this.getAccountNumber()
              });
          },
          observe: {
              [observeKey]: {
                  methods: ['push', 'unshift', 'insertSlice', 'delete', 'deleteSlice'],
                  onCallBefore: () => {
                      ignoreSliceCalls = true;
                  },
                  onCall: ({method, args, result, state}) => {
                      ignoreSliceCalls = false;
                      args.forEach((arg, idx, array) => {
                          if(isObject(arg) && arg.unwrapped) {
                              array[idx] = arg.unwrapped;
                          }
                      });
                      // console.log('history', method, args, result, state);
                      MTProtoMessagePort.getInstance().invokeVoid('mirror', {
                          name: 'historyStorage',
                          key: joinDeepPath(historyStorage.key, observeKey, method),
                          value: args,
                          accountNumber: this.getAccountNumber()
                      });
                  }
              }
          }
      });
      // * can't listen as proxy because it won't call from inside of SlicedArray
      // * afterwards listening only outside calls
      // * also make sure that slice is included in the history
      const slicedArrayToObserve = observed[observeKey];
      const originalConstructSlice = slicedArrayToObserve.constructSlice.bind(slicedArrayToObserve);
      slicedArrayToObserve.constructSlice = (...args) => {
          const result = originalConstructSlice(...args);
          const proxy = wrapObject(result, {
              methods: ['setEnd', 'unsetEnd', 'splice'],
              onCall: ({method, args, result, state}) => {
                  if(ignoreSliceCalls) {
                      return;
                  }
                  const index = slicedArrayToObserve.slices.indexOf(proxy);
                  if(index === -1) {
                      // console.warn('slice unknown call', observed, proxy);
                      return;
                  }
                  // console.log('slice call', method, args, result, state);
                  MTProtoMessagePort.getInstance().invokeVoid('mirror', {
                      name: 'historyStorage',
                      key: joinDeepPath(historyStorage.key, 'slices', index, method),
                      value: args,
                      accountNumber: this.getAccountNumber()
                  });
              }
          }, historyStorage);
          proxy.unwrapped = result;
          return proxy;
      };
      slicedArrayToObserve.slices.splice(0, Infinity, slicedArrayToObserve.constructSlice());
      return observed;
  }

  getHistoryStorage(peerId, threadId) {
      var _a, _b, _c;
      var _d, _e, _f;
      if(threadId) {
          // threadId = this.getLocalMessageId(threadId);
          return (_b = (_e = ((_a = (_d = this.threadsStorage)[peerId]) !== null && _a !== void 0 ? _a : (_d[peerId] = {})))[threadId]) !== null && _b !== void 0 ? _b : (_e[threadId] = this.createHistoryStorage({type: 'replies', peerId, threadId}));
      }
      return (_c = (_f = this.historiesStorage)[peerId]) !== null && _c !== void 0 ? _c : (_f[peerId] = this.processNewHistoryStorage(peerId, this.createHistoryStorage({type: 'history', peerId})));
  }

  historyStorageAsTransferable(historyStorage) {
      const {history, searchHistory, maxId} = historyStorage;
      const historyStorageCopy = {};
      passHistoryStorageProperties.forEach((prop) => {
          // @ts-ignore
          historyStorageCopy[prop] = historyStorage[prop];
      });
      const ret = Object.assign(Object.assign({}, historyStorageCopy), {history: undefined, historySerialized: history.toJSON(), searchHistory: undefined, searchHistorySerialized: searchHistory === null || searchHistory === void 0 ? void 0 : searchHistory.toJSON(), maxId});
      for(const key in ret) {
          if(ret[key] === undefined) {
              delete ret[key];
          }
      }
      return ret;
  }

  isFetchIntervalNeeded(peerId) {
      return peerId.isAnyChat() && (!this.appChatsManager.isInChat(peerId.toChatId()) ||
          this.appChatsManager.isForum(peerId.toChatId()));
  }

  getMigration(peerId) {
      const next = this.migratedFromTo[peerId];
      const prev = this.migratedToFrom[peerId];
      return next || prev ? {next, prev} : undefined;
  }

  getHistoryType(peerId, {threadId, monoforumPeerId} = {}) {
      if(monoforumPeerId)
          return HistoryType.Monoforum;
      if(threadId) {
          if(this.appPeersManager.isBotforum(peerId)) {
              return HistoryType.Topic;
          }
          else if(peerId.isUser()) {
              return HistoryType.Saved;
          }
          else if(this.appPeersManager.isForum(peerId)) {
              return HistoryType.Topic;
          }
          else {
              return HistoryType.Thread;
          }
      }
      else {
          return HistoryType.Chat;
      }
  }

  processRequestHistoryOptions(options) {
      var _a, _b, _c, _d, _e;
      (_a = options.offsetId) !== null && _a !== void 0 ? _a : (options.offsetId = 0);
      (_b = options.historyType) !== null && _b !== void 0 ? _b : (options.historyType = this.getHistoryType(options.peerId, {threadId: options.threadId, monoforumPeerId: options.monoforumThreadId}));
      (_c = options.searchType) !== null && _c !== void 0 ? _c : (options.searchType = getSearchType(options));
      if(options.savedReaction) {
          options.savedReaction = options.savedReaction.filter(Boolean);
          if(!options.savedReaction.length) {
              delete options.savedReaction;
          }
          else {
              (_d = options.inputFilter) !== null && _d !== void 0 ? _d : (options.inputFilter = {_: 'inputMessagesFilterEmpty'});
          }
      }
      if(options.addOffset === undefined) {
          options.addOffset = 0;
          if(options.backLimit) {
              options.addOffset = -options.backLimit;
              options.limit += options.backLimit;
          }
      }
      if(TEST_NO_SAVED && options.historyType === HistoryType.Saved) {
          throw makeError('SAVED_DIALOGS_UNSUPPORTED');
      }
      (_e = options.historyStorage) !== null && _e !== void 0 ? _e : (options.historyStorage = options.searchType ?
          this.getSearchStorage(options) :
          this.getHistoryStorage(options.peerId, options.monoforumThreadId || options.threadId));
      return options;
  }

  mergeUgramPreservedHistory(options, result) {
      if(options.inputFilter || options.searchType || !options.peerId || !this.appUgramManager?.shouldKeepDeletedMessages()) {
          return result;
      }
      return this.appUgramManager.getPreservedMessages(options.peerId).then((preserved) => {
          if(!preserved.length) {
              return result;
          }
          const isForum = this.appPeersManager.isForum(options.peerId);
          const isBotforum = this.appPeersManager.isBotforum(options.peerId);
          const threadId = options.threadId || options.monoforumThreadId;
          const {history, restoredMessages} = mergePreservedHistory(result.history, preserved, {
              isTopEnd: result.isEnd?.top,
              isBottomEnd: result.isEnd?.bottom,
              offsetId: options.offsetId,
              matchesThread: threadId ? (message) => getMessageThreadId(message, {isForum, isBotforum}) === threadId : undefined
          });
          if(!restoredMessages.length) {
              return result;
          }
          const storage = this.getHistoryMessagesStorage(options.peerId);
          for(const message of restoredMessages) {
              if(!this.getMessageFromStorage(storage, message.mid)) {
                  this.setMessageToStorage(storage, message);
              }
          }
          return Object.assign(Object.assign({}, result), {
              history,
              count: Math.max(result.count || 0, history.length)
          });
      });
  }

  async hydrateLocalHistorySlice(options) {
      const {peerId, threadId, monoforumThreadId, offsetId = 0, limit = 50, historyStorage} = options;
      if(!peerId || !historyStorage?.history) {
          return {messages: [], hasMore: false};
      }
      const accountNumber = typeof this.getAccountNumber === 'function' ? this.getAccountNumber() : 1;
      const fetched = await readCachedMessagesPage({
          accountNumber,
          peerId,
          threadId: threadId || monoforumThreadId,
          offsetId,
          limit: limit + 1
      });
      if(!fetched.length) {
          return {messages: [], hasMore: false};
      }
      const hasMore = fetched.length > limit;
      const messages = hasMore ? fetched.slice(0, limit) : fetched;
      const storage = this.getHistoryMessagesStorage(peerId);
      const mids = [];
      for(const msg of messages) {
          const mid = msg.mid ?? msg.id;
          if(mid === undefined) continue;
          if(!this.getMessageFromStorage(storage, mid)) {
              this.setMessageToStorage(storage, msg);
          }
          mids.push(mid);
      }
      if(mids.length) {
          historyStorage.history.insertSlice(mids);
      }
      return {messages, hasMore};
  }

  getHistory(options) {
      if(options.includeOffset) {
          options.offsetId = this.appMessagesIdsManager.incrementMessageId(options.offsetId, 1);
          delete options.includeOffset;
      }
      this.processRequestHistoryOptions(options);
      const {historyStorage, limit, addOffset, offsetId, offsetPeerId, needRealOffsetIdOffset} = options;
      const isPeerRestrictedPromise = options.peerId ?
          this.appPeersManager.isPeerRestricted(options.peerId) :
          false;
      if(isPeerRestrictedPromise instanceof Promise) {
          return isPeerRestrictedPromise.then(() => this.getHistory(options));
      }
      else if(isPeerRestrictedPromise) {
          return createEmptyHistoryResult(historyStorage);
      }
      const getPossibleSlice = () => {
          let haveSlice;
          if(historyStorage.searchHistory) {
              haveSlice = historyStorage.searchHistory.sliceMe(offsetId ? `${offsetPeerId}_${offsetId}` : undefined, addOffset, limit);
          }
          else {
              haveSlice = historyStorage.history.sliceMe(offsetId, addOffset, limit);
          }
          return haveSlice;
      };
      const isThreadTemporary = options.threadId && isTempId(options.threadId);
      const willFill = options.fetchIfWasNotFetched && !historyStorage.wasFetched && !isThreadTemporary;
      const haveSlice = getPossibleSlice();
      if(!willFill &&
          haveSlice &&
          (haveSlice.slice.length === limit || (haveSlice.fulfilled & SliceEnd.Both) === SliceEnd.Both) &&
          (!needRealOffsetIdOffset || haveSlice.slice.isEnd(SliceEnd.Bottom))) {
          return this.mergeUgramPreservedHistory(options, {
              count: historyStorage.count,
              history: Array.from(haveSlice.slice),
              isEnd: haveSlice.slice.getEnds(),
              offsetIdOffset: haveSlice.offsetIdOffset,
              messages: options.isCacheableSearch ? haveSlice.slice.map((str) => this.getMessageByPeer(+str.split('_')[0], +str.split('_')[1])) : undefined
          });
      }
      if(isThreadTemporary) {
          return createEmptyHistoryResult(historyStorage);
      }
      const isOffline = !!this.apiManager?.isOffline?.();
      if(options.searchType) {
          if(isOffline) {
              return runOfflineMessageSearch(this, options, searchCachedMessages);
          }
      }
      const buildOfflineHistoryResult = (hydrated) => {
          const slice = getPossibleSlice();
          const f = slice?.slice;
          const mids = f?.length ? Array.from(f) : hydrated.messages.map((m) => m.mid ?? m.id);
          const isEnd = {top: !hydrated.hasMore, bottom: !offsetId};
          return this.mergeUgramPreservedHistory(options, {
              count: Math.max(historyStorage.count || 0, mids.length),
              history: mids,
              isEnd,
              offsetIdOffset: slice?.offsetIdOffset || 0
          });
      };
      if(!options.searchType && options.peerId && isOffline) {
          return this.hydrateLocalHistorySlice(options).then(buildOfflineHistoryResult);
      }
      const hydratePromise = !options.searchType && options.peerId ?
          this.hydrateLocalHistorySlice(options) :
          Promise.resolve({messages: [], hasMore: false});
      return hydratePromise.then((hydrated) => this.fillHistoryStorage(options).then((historyResult) => {
          var _a;
          if(options.searchType === 'uncached') {
              const mids = historyResult.messages.map((message) => message.mid);
              const uncachedResult = {
                  count: (_a = historyResult.count) !== null && _a !== void 0 ? _a : historyStorage.count,
                  history: mids,
                  isEnd: historyStorage.history.slice.getEnds(),
                  offsetIdOffset: (historyResult === null || historyResult === void 0 ? void 0 : historyResult.offset_id_offset) || 0,
                  nextRate: historyResult === null || historyResult === void 0 ? void 0 : historyResult.next_rate,
                  messages: historyResult.messages,
                  flood: historyResult === null || historyResult === void 0 ? void 0 : historyResult.search_flood
              };
              return this.mergeLocalSearchResults(options, uncachedResult);
          }
          const slice = getPossibleSlice();
          const f = (slice === null || slice === void 0 ? void 0 : slice.slice) || historyStorage.history.constructSlice();
          const isEnd = f.getEnds();
          let offsetIdOffset;
          if(needRealOffsetIdOffset) {
              offsetIdOffset = historyResult.offset_id_offset || 0;
          }
          else {
              offsetIdOffset = (slice === null || slice === void 0 ? void 0 : slice.offsetIdOffset) || historyStorage.count;
          }
          return this.mergeUgramPreservedHistory(options, {
              count: historyStorage.count,
              history: Array.from(f),
              isEnd,
              offsetIdOffset,
              messages: options.isCacheableSearch ? f.map((v) => this.getMessageByPeer(v.split('_')[0].toPeerId(), +v.split('_')[1])) : undefined
          });
      }, (error) => {
          if(isOfflineError(error)) {
              if(options.searchType) {
                  return runOfflineMessageSearch(this, options, searchCachedMessages);
              }
              return buildOfflineHistoryResult(hydrated);
          }
          throw error;
      }));
  }

  isHistoryResultEnd({historyResult, limit, addOffset, offsetId, offsetPeerId, inputFilter, peerId}) {
      const {offset_id_offset, messages} = historyResult;
      const mids = messages.map(({mid}) => mid);
      const count = historyResult.count || messages.length;
      const topWasMeantToLoad = addOffset < 0 ? limit + addOffset : limit;
      const bottomWasMeantToLoad = Math.abs(addOffset);
      // * means global search
      // * have to reset offsetId, because messages aren't sorted and can be loaded only from the top
      if(!peerId && inputFilter) {
          offsetId = 0;
      }
      let offsetIdOffset = offset_id_offset;
      let isTopEnd = false, isBottomEnd = !offsetId;
      let topLoaded = messages.length, bottomLoaded = 0;
      let isOffsetIncluded = false;
      const serverOffsetId = offsetId && getServerMessageId(offsetId);
      if(serverOffsetId) {
          let i = 0;
          for(const length = mids.length; i < length; ++i) {
              if(offsetId > mids[i]) {
                  break;
              }
          }
          isOffsetIncluded = mids.includes(offsetId);
          topLoaded = messages.length - i;
          bottomLoaded = i;
      }
      // offsetIdOffset = undefined;
      // if(offsetIdOffset === undefined && !bottomWasMeantToLoad) {
      //   offsetIdOffset = 0;
      // }
      if(offsetIdOffset !== undefined) {
          isTopEnd = offsetIdOffset >= (count - topWasMeantToLoad) || count < topWasMeantToLoad;
          isBottomEnd = !offsetIdOffset || (addOffset < 0 && (offsetIdOffset + addOffset) <= 0);
      }
      else if(serverOffsetId) {
          if(topWasMeantToLoad)
              isTopEnd = topLoaded < topWasMeantToLoad;
          if(bottomWasMeantToLoad)
              isBottomEnd = bottomLoaded < bottomWasMeantToLoad;
          if(isTopEnd || isBottomEnd) {
              offsetIdOffset = isTopEnd ? count - topLoaded : bottomLoaded - +isOffsetIncluded;
          }
      }
      else if(messages.length >= count) {
          isTopEnd = true;
          isBottomEnd = true;
      }
      offsetIdOffset !== null && offsetIdOffset !== void 0 ? offsetIdOffset : (offsetIdOffset = 0);
      return {
          count,
          offsetIdOffset,
          isTopEnd,
          isBottomEnd,
          mids,
          topWasMeantToLoad,
          bottomWasMeantToLoad,
          topLoaded,
          bottomLoaded
      };
  }

  mergeHistoryResult(options) {
      const {slicedArray, historyResult, offsetId, addOffset, peerId, historyStorage} = options;
      const searchSlicedArray = historyStorage === null || historyStorage === void 0 ? void 0 : historyStorage.searchHistory;
      const {messages} = historyResult;
      const isEnd = this.isHistoryResultEnd(options);
      const {count, offsetIdOffset, mids} = isEnd;
      const migration = this.getMigration(peerId);
      if(migration && historyStorage && historyStorage.type !== 'replies') {
          if(migration.prev) {
              isEnd.isTopEnd = false;
          }
          else if(migration.next) {
              if(isEnd.isBottomEnd) {
                  mids.unshift(this.appMessagesIdsManager.generateMessageId(1, migration.next.toChatId()));
                  isEnd.isBottomEnd = false;
              }
          }
      }
      // * add bound manually.
      // * offset_id will be inclusive only if there is 'add_offset' <= -1 (-1 - will only include the 'offset_id')
      // * check that offset_id is not 0
      if(!FETCH_TARGETED_MESSAGE &&
          offsetId &&
          getServerMessageId(offsetId) &&
          !mids.includes(offsetId) &&
          offsetIdOffset <= count &&
          (addOffset || 0) >= 0 && // ! warning
          !searchSlicedArray &&
          !!historyStorage.history.findSlice(offsetId)) {
          let i = 0;
          for(const length = mids.length; i < length; ++i) {
              if(offsetId > mids[i]) {
                  break;
              }
          }
          mids.splice(i, 0, offsetId);
      }
      let slice, hadSlice;
      if(!count) {
          slice = slicedArray.slice;
          hadSlice = true;
      }
      else if(searchSlicedArray) {
          let full = messages.map((message) => `${message.peerId}_${message.mid}`);
          full = full.filter((str) => !searchSlicedArray.first.includes(str));
          slice = searchSlicedArray.insertSlice(full);
          hadSlice = !!slice;
      }
      else {
          slice = slicedArray.insertSlice(mids);
          hadSlice = !!slice;
          slice || (slice = slicedArray.slice);
          if(hadSlice && historyStorage?.onMidInsertion) {
              mids.forEach(historyStorage.onMidInsertion);
          }
      }
      if(hadSlice) {
          if(isEnd.isTopEnd) {
              slice.setEnd(SliceEnd.Top);
          }
          if(isEnd.isBottomEnd) {
              slice.setEnd(SliceEnd.Bottom);
          }
      }
      return Object.assign({slice, mids, messages}, isEnd);
  }

  async fillHistoryStorage(options) {
      var _a, _b, _c;
      const {offsetId, historyStorage, inputFilter, recursion // save before setting
       } = options;
      options.recursion = true;
      let {peerId} = options;
      const wasMaxId = historyStorage.maxId;
      const middleware = this.middleware.get();
      let migration = this.getMigration(peerId);
      let requestPeerId = peerId;
      if(offsetId && (migration === null || migration === void 0 ? void 0 : migration.prev) && getServerMessageId(offsetId) === offsetId) {
          requestPeerId = migration.prev;
      }
      if(peerId) {
          peerId = options.peerId = this.appPeersManager.getPeerMigratedTo(peerId) || peerId;
      }
      const isRequestingLegacy = requestPeerId !== peerId;
      const isRequestingGlobalCacheable = options.searchType === 'cached' && options.isCacheableSearch;
      if(isRequestingGlobalCacheable && historyStorage.nextRate) {
          const last = historyStorage.searchHistory.last;
          const [peerId, mid] = last[last.length - 1].split('_');
          // * the key already holds the mid, don't look up a message that can be gone by now
          options.offsetId = +mid;
          options.offsetPeerId = peerId.toPeerId();
          options.nextRate = historyStorage.nextRate;
      }
      const historyResult = await this.requestHistory(Object.assign(Object.assign({}, options), {peerId: requestPeerId}));
      if(!middleware()) {
          return;
      }
      if(isRequestingGlobalCacheable) {
          historyStorage.nextRate = historyResult.next_rate;
      }
      const mergedResult = this.mergeHistoryResult(Object.assign(Object.assign({}, options), {slicedArray: historyStorage.history, historyResult, peerId: requestPeerId}));
      historyStorage.wasFetched = true;
      const {count, isBottomEnd, isTopEnd, slice, messages, topWasMeantToLoad, bottomWasMeantToLoad, topLoaded, bottomLoaded} = mergedResult;
      if(!isRequestingLegacy) {
          historyStorage.count = count;
      }
      if(!inputFilter)
          for(let i = 0, length = messages.length; i < length; ++i) {
              const message = messages[i];
              if(this.mergeReplyKeyboard(historyStorage, message)) {
                  this.rootScope.dispatchEvent('history_reply_markup', {peerId});
              }
          }
      if(!inputFilter && isBottomEnd) {
          const newMaxId = slice[0];
          if(historyStorage.maxId === wasMaxId) {
              const first = historyStorage.history.first;
              if(first !== slice) {
                  historyStorage.history.deleteSlice(first);
              }
              if(historyStorage.maxId !== newMaxId) {
                  historyStorage._maxId = slice[0]; // ! WARNING
                  this.reloadConversation(peerId);
              }
          }
      }
      // * load grouped missing messages (only once per recursion)
      if(!inputFilter && !recursion) {
          const firstMessage = messages[0];
          const lastMessage = messages[messages.length - 1];
          const fillMissingGroupedMessages = async(bottom) => {
              if(!middleware()) {
                  return;
              }
              const {isEnd, history, messages = history.map((mid) => this.getMessageByPeer(peerId, mid))} = await this.getHistory(Object.assign(Object.assign({}, options), {offsetId: (bottom ? firstMessage : lastMessage).mid, limit: (MESSAGES_ALBUM_MAX_SIZE + 1) * 2, addOffset: -(MESSAGES_ALBUM_MAX_SIZE + 1)}));
              if(!middleware()) {
                  return;
              }
              // * erase unfilled grouped messages if they're last elements in their history slices
              if(!isEnd[bottom ? 'bottom' : 'top']) {
                  if(!bottom)
                      messages.reverse();
                  const messagesSlice = messages.slice(0, MESSAGES_ALBUM_MAX_SIZE);
                  const groupedIds = messagesSlice.map((message) => message.grouped_id);
                  const slice = messagesSlice[0] && historyStorage.history.findSlice(messagesSlice[0].mid);
                  if(groupedIds[0] &&
                      groupedIds[0] !== groupedIds[MESSAGES_ALBUM_MAX_SIZE - 1] &&
                      slice &&
                      slice.index === (bottom ? 0 : slice.slice.length - 1)) {
                      messagesSlice.forEach((message) => {
                          if(message.grouped_id === groupedIds[0]) {
                              historyStorage.history.delete(message.mid);
                          }
                      });
                  }
              }
          };
          if(!isBottomEnd && (firstMessage === null || firstMessage === void 0 ? void 0 : firstMessage.grouped_id)) {
              await fillMissingGroupedMessages(true);
          }
          if(!isTopEnd && (lastMessage === null || lastMessage === void 0 ? void 0 : lastMessage.grouped_id) && lastMessage.grouped_id !== (firstMessage === null || firstMessage === void 0 ? void 0 : firstMessage.grouped_id)) {
              await fillMissingGroupedMessages(false);
          }
      }
      // * grouped end
      if(options.threadId) {
          if(isTopEnd && options.historyType === HistoryType.Thread) {
              const last = historyStorage.history.last;
              const firstMessage = this.getMessageByPeer(peerId, options.threadId /* last[last.length - 1] */);
              const message = this.getMessageWithReplies(firstMessage);
              const threadServiceMid = this.generateThreadServiceStartMessage(message);
              const mids = this.getMidsByMessage(message);
              const addSlice = [
                  threadServiceMid,
                  ...mids.sort((a, b) => b - a)
              ];
              // * shouldn't happen, but just in case
              forEachReverse(addSlice, (mid, idx, arr) => {
                  if(last.includes(mid)) {
                      arr.splice(idx, 1);
                  }
              });
              const lastLength = last.length;
              if(last.isEnd(SliceEnd.Top) && lastLength) {
                  addSlice.unshift(last[lastLength - 1]);
              }
              historyStorage.history.insertSlice(addSlice);
              this.log('inserted thread service start message', peerId, options.threadId, threadServiceMid);
          }
          return historyResult;
      }
      // * support migrated chats
      // * if found migrated chat during the load
      migration !== null && migration !== void 0 ? migration : (migration = this.getMigration(peerId));
      if((migration === null || migration === void 0 ? void 0 : migration.prev) && topWasMeantToLoad !== topLoaded && !isTopEnd) {
          const toLoad = topWasMeantToLoad - topLoaded;
          const migratedResult = await this.fillHistoryStorage(Object.assign(Object.assign({}, options), {peerId: migration.prev, offsetId: 0, limit: toLoad, addOffset: 0}));
          historyResult.messages.push(...migratedResult.messages);
          const migratedResultCount = (_a = migratedResult.count) !== null && _a !== void 0 ? _a : migratedResult.messages.length;
          historyResult.count = (historyResult.count || 0) + migratedResultCount;
      } /*  else if(migration?.prev && inputFilter) {
        const migratedResult = await this.requestHistory({
          ...options,
          peerId: migration.prev,
          offsetId: 0,
          limit: 1
        });

        const migratedResultCount = (migratedResult as MessagesMessages.messagesMessagesSlice).count ?? migratedResult.messages.length;
        (historyResult as MessagesMessages.messagesMessagesSlice).count = ((historyResult as MessagesMessages.messagesMessagesSlice).count || 0) + migratedResultCount;

        const offsetIdOffset = (historyResult as MessagesMessages.messagesMessagesSlice).offset_id_offset || 0;
        (historyResult as MessagesMessages.messagesMessagesSlice).offset_id_offset = offsetIdOffset + migratedResultCount;
      } */
      else if(((migration === null || migration === void 0 ? void 0 : migration.next) || isRequestingLegacy) && bottomWasMeantToLoad !== bottomLoaded && !isBottomEnd) {
          const toLoad = bottomWasMeantToLoad - bottomLoaded;
          const migratedResult = await this.fillHistoryStorage(Object.assign(Object.assign({}, options), {offsetId: this.appMessagesIdsManager.generateMessageId(1, peerId.toChatId()), limit: toLoad, addOffset: -toLoad}));
          historyResult.messages.unshift(...migratedResult.messages);
          const migratedResultCount = (_b = migratedResult.count) !== null && _b !== void 0 ? _b : migratedResult.messages.length;
          historyResult.count = (historyResult.count || 0) + migratedResultCount;
          const offsetIdOffset = historyResult.offset_id_offset || 0;
          historyResult.offset_id_offset = offsetIdOffset + migratedResultCount;
      }
      else if(migration && inputFilter && !recursion) {
          const migratedResult = await this.requestHistory(Object.assign(Object.assign({}, options), {peerId: isRequestingLegacy ? peerId : migration.prev, offsetId: 0, limit: 1}));
          const migratedResultCount = (_c = migratedResult.count) !== null && _c !== void 0 ? _c : migratedResult.messages.length;
          historyResult.count = (historyResult.count || 0) + migratedResultCount;
          const offsetIdOffset = historyResult.offset_id_offset || 0;
          historyResult.offset_id_offset = offsetIdOffset + migratedResultCount;
      }
      if(!middleware()) {
          return;
      }
      // * migration end
      // * fill grouped messages when loading tags history
      if(inputFilter && options.savedReaction) {
          const differentGroupedMessages = historyResult.messages.filter((message) => message.grouped_id);
          await Promise.all(differentGroupedMessages.map((message) => {
              return this.getHistory({
                  peerId: message.peerId,
                  offsetId: message.mid,
                  limit: (MESSAGES_ALBUM_MAX_SIZE + 1) * 2,
                  addOffset: -(MESSAGES_ALBUM_MAX_SIZE + 1)
              });
          }));
          if(!middleware()) {
              return;
          }
      }
      return historyResult;
  }

  /**
   * @param {object} options
   * @param {number} [options.minDate] Unix timestamp in seconds.
   * @param {number} [options.maxDate] Unix timestamp in seconds.
   */
  requestHistory({peerId, offsetId = 0, limit = 50, addOffset = 0, offsetDate = 0, threadId = 0, monoforumThreadId, offsetPeerId, nextRate = 0, folderId, query, inputFilter, minDate = 0, maxDate = 0, historyType = this.getHistoryType(peerId, {threadId}), chatType, communityId, fromPeerId, savedReaction, isPublicHashtag, isPublicPosts, allowStars}) {
      const fetchTargetedMessage = FETCH_TARGETED_MESSAGE && !addOffset;
      if(fetchTargetedMessage) {
          addOffset = -1;
          limit += 1;
      }
      const offsetMessage = offsetId && this.getMessageByPeer(offsetPeerId || peerId, offsetId);
      offsetPeerId !== null && offsetPeerId !== void 0 ? offsetPeerId : (offsetPeerId = offsetMessage === null || offsetMessage === void 0 ? void 0 : offsetMessage.peerId);
      offsetId = getServerMessageId(offsetId) || 0;
      threadId = historyType === HistoryType.Saved ? threadId : (getServerMessageId(threadId) || 0);
      let options;
      let method;
      const commonOptions = {
          peer: this.appPeersManager.getInputPeerById(peerId),
          offset_id: offsetId,
          offset_date: offsetDate,
          add_offset: addOffset,
          limit,
          max_id: 0,
          min_id: 0,
          hash: 0
      };
      if(savedReaction) {
          inputFilter !== null && inputFilter !== void 0 ? inputFilter : (inputFilter = {_: 'inputMessagesFilterEmpty'});
      }
      if(isPublicHashtag || isPublicPosts) {
          const searchOptions = Object.assign(Object.assign({}, commonOptions), {offset_rate: nextRate, offset_peer: this.appPeersManager.getInputPeerById(offsetPeerId)});
          if(isPublicHashtag) {
              searchOptions.hashtag = query.slice(1);
          }
          else {
              searchOptions.query = query;
              searchOptions.allow_paid_stars = allowStars;
          }
          method = 'channels.searchPosts';
          options = searchOptions;
      }
      else if(inputFilter && peerId && !communityId && !nextRate && folderId === undefined /*  || !query */) {
          const savedPeerIdInput = monoforumThreadId ?
              this.appPeersManager.getInputPeerById(monoforumThreadId) :
              historyType === HistoryType.Saved ?
                  this.appPeersManager.getInputPeerById(threadId) :
                  undefined;
          const searchOptions = Object.assign(Object.assign({}, commonOptions), {q: query || '', filter: inputFilter, min_date: minDate, max_date: maxDate, top_msg_id: historyType === HistoryType.Saved ? undefined : threadId, saved_peer_id: savedPeerIdInput, from_id: fromPeerId ? this.appPeersManager.getInputPeerById(fromPeerId) : undefined, saved_reaction: savedReaction});
          method = 'messages.search';
          options = searchOptions;
      }
      else if(inputFilter) {
          const searchGlobalOptions = Object.assign(Object.assign({}, commonOptions), {q: query || '', filter: inputFilter, min_date: minDate, max_date: maxDate, offset_rate: nextRate, offset_peer: this.appPeersManager.getInputPeerById(offsetPeerId), folder_id: communityId ? undefined : folderId, community: communityId ? this.appChatsManager.getChannelInput(communityId) : undefined, users_only: chatType === 'users' || undefined, groups_only: chatType === 'groups' || undefined, broadcasts_only: chatType === 'channels' || undefined});
          method = 'messages.searchGlobal';
          options = searchGlobalOptions;
      }
      else if(historyType === HistoryType.Thread || historyType === HistoryType.Topic) {
          const getRepliesOptions = Object.assign(Object.assign({}, commonOptions), {msg_id: threadId});
          method = 'messages.getReplies';
          options = getRepliesOptions;
      }
      else if(historyType === HistoryType.Monoforum) {
          const getSavedHistoryOptions = Object.assign(Object.assign({}, commonOptions), {parent_peer: this.appPeersManager.getInputPeerById(peerId), peer: this.appPeersManager.getInputPeerById(monoforumThreadId)});
          method = 'messages.getSavedHistory';
          options = getSavedHistoryOptions;
      }
      else if(historyType === HistoryType.Saved) {
          const getSavedHistoryOptions = Object.assign(Object.assign({}, commonOptions), {peer: this.appPeersManager.getInputPeerById(threadId)});
          method = 'messages.getSavedHistory';
          options = getSavedHistoryOptions;
      }
      else {
          const getHistoryOptions = Object.assign({}, commonOptions);
          method = 'messages.getHistory';
          options = getHistoryOptions;
      }
      const promise = this.apiManager.invokeApiSingle(method, options, {
          // timeout: APITIMEOUT,
          noErrorBox: true,
          failIfOffline: true
      });
      return promise.then((historyResult) => {
          if(DEBUG) {
              this.log('requestHistory result:', peerId, copy(historyResult), offsetId, limit, addOffset);
          }
          const {messages} = historyResult;
          this.saveApiResult(historyResult);
          this.persistMessagesToLocalCache?.(messages, peerId);
          // Mirror `pFlags.pinned` onto messages returned by a pinned-filter
          // query. `onUpdatePinnedMessages` only fires for *changes* the server
          // pushes during this session; messages already pinned before the
          // session started would otherwise stay flagless in the regular
          // history storage, conflicting with later writes of the same
          // message and breaking call sites that read `message.pFlags.pinned`
          // (e.g. the bubble context menu's Pin/Unpin choice).
          if((inputFilter === null || inputFilter === void 0 ? void 0 : inputFilter._) === 'inputMessagesFilterPinned' && messages.length) {
              const channelId = this.appPeersManager.isChannel(peerId) ? peerId.toChatId() : undefined;
              const storage = this.getHistoryMessagesStorage(peerId);
              for(const message of messages) {
                  if(!message || message._ === 'messageEmpty')
                      continue;
                  const mid = this.appMessagesIdsManager.generateMessageId(message.id, channelId);
                  const stored = storage.get(mid);
                  if(stored && !stored.pFlags.pinned) {
                      this.modifyMessage(stored, (m) => {
                          m.pFlags.pinned = true;
                      }, storage);
                  }
              }
          }
          if(fetchTargetedMessage) {
              const index = messages.findIndex((message) => message.id === offsetId);
              // if(index !== -1) {
              //   messages.splice(index, 1);
              // }
          }
          if('pts' in historyResult) {
              this.apiUpdatesManager.addChannelState(peerId.toChatId(), historyResult.pts);
          }
          let length = messages.length, count = historyResult.count;
          if(length && !messages[length - 1]) {
              messages.splice(length - 1, 1);
              length--;
              count--;
          }
          return historyResult;
      }, (error) => {
          switch(error.type) {
              case 'CHANNEL_PRIVATE':
                  let channel = this.appChatsManager.getChat(peerId.toChatId());
                  if(channel._ === 'channel') {
                      channel = {
                          _: 'channelForbidden',
                          id: channel.id,
                          access_hash: channel.access_hash,
                          title: channel.title,
                          pFlags: channel.pFlags
                      };
                  }
                  this.appChatsManager.saveApiChats([channel]);
                  this.apiUpdatesManager.processLocalUpdate({
                      _: 'updateChannel',
                      channel_id: channel.id
                  });
                  break;
          }
          throw error;
      });
  }
}
