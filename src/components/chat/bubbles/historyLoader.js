import {ChatType} from '@components/chat/chatType';
import {readLocalHistoryForRequest} from '@components/chat/localHistory';
import mergeEphemeralHistoryForRender from '@components/chat/mergeEphemeralHistoryForRender';
import {paintHistoryResult, paintScheduledHistory} from '@components/chat/requestHistoryPaint';
import {syncGroupedDeletedBubbles} from '@components/chat/ugramHistory';
import {getMid, isMessage} from '@components/chat/utils';
import DEBUG from '@config/debug';
import flatten from '@helpers/array/flatten';
import reflowScrollableElement from '@helpers/dom/reflowScrollableElement';
import noop from '@helpers/noop';
import {fastRafPromise} from '@helpers/schedulers';
import pause from '@helpers/schedulers/pause';
import {SliceEnd} from '@helpers/slicedArray';
import windowSize from '@helpers/windowSize';
import {getHeavyAnimationPromise} from '@hooks/useHeavyAnimationCheck';
import {appSettings} from '@stores/appSettings';
import {getCachedScheduledMessages, scheduledMessagesStore} from '@stores/chatQueries';
import {setPeerLanguageLoaded} from '@stores/peerLanguage';
import {EMPTY_FULL_MID, PEER_CHANGED_ERROR, makeFullMid, shouldShowUnknownUserPlaceholder, splitFullMid} from '@components/chat/bubbles/shared';
import backend from '@backend';
import {MessageKind, SearchFilterKind} from '@backend/model';

export const BubblesHistoryLoaderMixin = {
  initBatchProcessorHandler() {
        this.processBatch = async(...args) => {
            var _a, _b;
            let [loadQueue, m, log] = args;
            const filterQueue = (queue) => {
                return queue.filter((details) => {
                    // message can be deleted during rendering
                    if(!details) {
                        return false;
                    }
                    const mid = getMid(details.message);
                    const changedMid = this.changedMids.get(mid);
                    if(changedMid !== undefined && isMessage(details.message)) {
                        const resolved = this.chat.getMessage(makeFullMid(details.message.peerId, changedMid));
                        if(resolved) {
                            details.message = resolved;
                            details.bubble._ugramMessage = resolved;
                            this.bubbleGroups.changeBubbleMessage(details.bubble, resolved);
                            this.updateLocalOnEdit.get(details.bubble)?.(resolved);
                        }
                    }
                    return this.getBubble(this.makeFullMid(details.message)) === details.bubble &&
                        !this.changedMids.has(getMid(details.message));
                });
            };
            loadQueue = filterQueue(loadQueue);
            log('messages rendered');
            const {firstGroup, lastGroup} = this.bubbleGroups;
            const firstMid = firstGroup === null || firstGroup === void 0 ? void 0 : firstGroup.firstMid;
            const lastMid = lastGroup === null || lastGroup === void 0 ? void 0 : lastGroup.lastMid;
            const {groups, avatarPromises} = this.groupBubbles(
                loadQueue.filter((details) => details.updatePosition && !this.bubblesToReplace.has(details.bubble))
            );
            const {firstGroup: newFirstGroup, lastGroup: newLastGroup} = this.bubbleGroups;
            const newFirstMid = newFirstGroup === null || newFirstGroup === void 0 ? void 0 : newFirstGroup.firstMid;
            let newLastMid = newLastGroup === null || newLastGroup === void 0 ? void 0 : newLastGroup.lastMid;
            // * fix slicing sponsored before render
            const sponsoredItem = loadQueue.find(({message}) => backend.model.message.isRegular(message) && backend.model.message.isSponsored(message));
            if(sponsoredItem) {
                newLastMid = getMid(sponsoredItem.message);
            }
            const changedTop = firstMid !== newFirstMid;
            const changedBottom = !!lastGroup && lastMid !== newLastMid; // if has no groups then save bottom scroll position
            const firstItem = loadQueue === null || loadQueue === void 0 ? void 0 : loadQueue[0];
            const firstReverse = firstItem === null || firstItem === void 0 ? void 0 : firstItem.reverse;
            const isOneSide = loadQueue.every(({reverse}) => reverse === firstReverse);
            // const reverse = loadQueue[0]?.reverse;
            const reverse = isOneSide ? firstReverse : changedTop && !changedBottom;
            log('changed ends', changedTop, changedBottom);
            // if(groups.length > 2 && loadQueue.length === 1) {
            //   debugger;
            // }
            const promises = loadQueue.reduce((acc, details) => {
                if(DEBUG && details.promises.length) {
                    const perf = performance.now();
                    const detailPromises = details.promises.slice();
                    const timePromises = detailPromises.map(async(promise) => { return (await promise, performance.now() - perf); });
                    Promise.all(timePromises).then((times) => {
                        log.groupCollapsed('media message time', performance.now() - perf, details, times);
                        times.forEach((time, idx) => {
                            log('media message time', time, idx, detailPromises[idx]);
                        });
                        log.groupEnd();
                    });
                }
                acc.push(...details.promises);
                return acc;
            }, []);
            promises.push(...avatarPromises);
            const isOffscreenMount = !this.chatInner?.parentElement;
            const mediaWait = promises.length ?
                (isOffscreenMount ?
                    Promise.race([Promise.all(promises).catch(noop), pause(8)]) :
                    Promise.all(promises).catch(noop)) :
                Promise.resolve();
            log('media promises to call', promises.length, loadQueue.length, this.isHeavyAnimationInProgress);
            await m(Promise.all([
                mediaWait,
                isOffscreenMount ? Promise.resolve() : getHeavyAnimationPromise(),
                this.setUnreadDelimiter()
            ]).catch(noop));
            if(!isOffscreenMount) {
                await m(fastRafPromise()); // have to be the last
            }
            log('media promises end');
            loadQueue = filterQueue(loadQueue);
            const {restoreScroll, scrollSaver} = this.prepareToSaveScroll(reverse, firstMid === newFirstMid, lastMid === newLastMid);
            // if(this.messagesQueueOnRender) {
            // this.messagesQueueOnRender();
            // }
            if(loadQueue.some((details) => details.canAnimateLadder)) {
                (_a = this.messagesQueueOnRenderAdditional) === null || _a === void 0 ? void 0 : _a.call(this);
            }
            this.ejectBubbles();
            const replacedOldBubbles = [];
            for(const [bubble, oldBubble] of this.bubblesToReplace) {
                const details = loadQueue.find((item) => item.bubble === bubble);
                if(!details) {
                    continue;
                }
                if(scrollSaver) {
                    scrollSaver.replaceSaved(oldBubble, bubble);
                }
                this.bubbleGroups.changeBubbleByBubble(oldBubble, bubble);
                const item = this.bubbleGroups.getItemByBubble(bubble);
                if(!item) {
                    const fallback = this.groupBubbles([details]);
                    for(const g of fallback.groups) {
                        if(!groups.includes(g)) {
                            groups.push(g);
                        }
                    }
                }
                else {
                    item.message = details.message;
                    if(oldBubble.isConnected) {
                        oldBubble.replaceWith(bubble);
                        item.mounted = true;
                    }
                    else {
                        item.mounted = false;
                    }
                    if(item.group && !groups.includes(item.group)) {
                        groups.push(item.group);
                    }
                }
                replacedOldBubbles.push(oldBubble);
                this.bubblesToReplace.delete(bubble);
            }
            if(this.chat.selection.isSelecting) {
                loadQueue.forEach(({bubble}) => {
                    this.chat.selection.toggleElementCheckbox(bubble, true);
                });
            }
            const msgModel = backend.model.message;
            loadQueue.forEach(({message, bubble, updatePosition}) => {
                if(isMessage(message) && msgModel.isClientOnly(message) && updatePosition) {
                    this.chatInner[msgModel.isSponsored(message) ? 'append' : 'prepend'](bubble);
                    return;
                }
            });
            this.bubbleGroups.mountUnmountGroups(groups);
            for(const oldBubble of replacedOldBubbles) {
                if(oldBubble.isConnected) {
                    oldBubble.remove();
                }
                oldBubble.middlewareHelper?.destroy?.();
            }
            syncGroupedDeletedBubbles(this.chatInner);
            if(this.chat.selection.isSelecting) {
                this.chat.selection.refreshSelectionGroup();
            }
            // this.bubbleGroups.findIncorrentPositions();
            (_b = this.updatePlaceholderPosition) === null || _b === void 0 ? void 0 : _b.call(this);
            restoreScroll === null || restoreScroll === void 0 ? void 0 : restoreScroll();
            m(pause(!this.chat.setPeerPromise ? 0 : 1000))
                .then(() => m(getHeavyAnimationPromise()))
                .then(() => {
                this.lazyLoadQueue.setAllSeen();
            }).catch(noop);
            // this.setStickyDateManually();
        };
  },
  async performHistoryResult(historyResult, reverse, includeEphemeralHistory = false) {
      var _a;
      const middleware = this.getMiddleware?.();
      const log = false || true ? this.log.bindPrefix('perform-' + (Math.random() * 1000 | 0)) : undefined;
      log === null || log === void 0 ? void 0 : log('start', this.chatInner.parentElement, historyResult);
      let history = historyResult.messages || historyResult.history;
      history = history.slice(); // need
      if(this.needReflowScroll) {
          reflowScrollableElement(this.scrollable.container);
          this.needReflowScroll = false;
      }
      const cb = (message) => {
          if(!message) {
              return;
          }
          else if(isMessage(message) && backend.model.message.isClientOnly(message)) {
              return this.processLocalMessageRender(message);
          }
          else {
              return this.safeRenderMessage({
                  message,
                  reverse,
                  canAnimateLadder: true
              });
          }
      };
      let isEnd;
      if(!this.scrollable.loadedAll['bottom'] || !this.scrollable.loadedAll['top']) {
          isEnd = historyResult.isEnd && {...historyResult.isEnd};
          if(!isEnd) {
              const historyStorage = this.chat.getHistoryStorage();
              const firstSlice = historyStorage.history.first;
              const lastSlice = historyStorage.history.last;
              isEnd = {top: false, bottom: false, both: false};
              if(firstSlice.isEnd(SliceEnd.Bottom) && (!firstSlice.length || history.includes(firstSlice[0]))) {
                  isEnd.bottom = true;
              }
              if(lastSlice.isEnd(SliceEnd.Top) && (!lastSlice.length || history.includes(lastSlice[lastSlice.length - 1]))) {
                  isEnd.top = true;
              }
          }
          if(!isEnd.bottom && this.setPeerOptions) {
              const {lastMsgFullMid, topMessageFullMid, savedPosition} = this.setPeerOptions;
              this.setPeerOptions = undefined;
              // ! warning
              if((lastMsgFullMid === EMPTY_FULL_MID && !(savedPosition === null || savedPosition === void 0 ? void 0 : savedPosition.mids)) || (topMessageFullMid !== EMPTY_FULL_MID && this.getBubble(topMessageFullMid)) || lastMsgFullMid === topMessageFullMid) {
                  isEnd.bottom = true;
              }
          }
      }
      const ephemeralMessages = await mergeEphemeralHistoryForRender(history, includeEphemeralHistory &&
          !this.ephemeralHistoryLoaded &&
          (this.chat.type === ChatType.Chat || this.chat.type === ChatType.Discussion) &&
          (this.scrollable.loadedAll.bottom || !!(isEnd === null || isEnd === void 0 ? void 0 : isEnd.bottom)), () => this.getEphemeralHistoryMessages());
      if(middleware && !middleware()) {
          return;
      }
      if(ephemeralMessages.length) {
          ++this.pendingEphemeralHistory;
      }
      const toMessage = (entry) => typeof (entry) === 'number' || typeof (entry) === 'string' ? this.chat.getMessage(entry) : entry;
      const messages = /* await Promise.all */ (history.map(toMessage));
      const setLoadedPromises = [];
      const hasMessagesToRender = messages.length > 0;
      if(isEnd === null || isEnd === void 0 ? void 0 : isEnd.top) {
          setLoadedPromises.push(this.setLoaded('top', true, !hasMessagesToRender));
      }
      if(isEnd === null || isEnd === void 0 ? void 0 : isEnd.bottom) {
          setLoadedPromises.push(this.setLoaded('bottom', true, !hasMessagesToRender));
      }
      if(setLoadedPromises.length) {
          await Promise.all(setLoadedPromises);
          if(middleware && !middleware()) {
              if(ephemeralMessages.length) {
                  this.pendingEphemeralHistory = Math.max(0, this.pendingEphemeralHistory - 1);
              }
              return;
          }
      }
      if(this.sponsoredMessageEvery && this.sponsoredMessagesAvailable.length) {
          const [readMaxId, chatMaxId] = await Promise.all([
              backend.messages.getReadMaxIdIfUnread(this.chat.peerId, this.chat.threadId),
              this.chat.getHistoryMaxId()
          ]);
          if(middleware && !middleware()) {
              if(ephemeralMessages.length) {
                  this.pendingEphemeralHistory = Math.max(0, this.pendingEphemeralHistory - 1);
              }
              return;
          }
          let prevGroupedId;
          const partModel = backend.model.participant;
          const msgModel = backend.model.message;
          for(const msg of messages) {
              if(!msg || partModel.isAdminLogEvent(msg))
                  continue;
              const mid = msg.mid;
              if(mid <= readMaxId)
                  continue;
              const msgKind = msgModel.kind(msg);
              const groupedId = msgKind === MessageKind.REGULAR ? msgModel.groupedId(msg) : undefined;
              if(groupedId && prevGroupedId === groupedId)
                  continue;
              prevGroupedId = groupedId;
              let add = 1;
              if(!groupedId && (msgKind === MessageKind.SERVICE ||
                  (msgKind === MessageKind.REGULAR && !msg.media && msg.message.length < 100))) {
                  add = 0.2;
              }
              this.messagesSinceLastSponsored += add;
              const addOffset = (reverse ? 1 : 0); // because we display *after* and reverse is before
              if(this.messagesSinceLastSponsored >= (this.sponsoredMessageEvery + addOffset)) {
                  this.messagesSinceLastSponsored = 0;
                  this.log('will render sponsored message after mid', mid);
                  this.sponsoredAfterMids.set(mid, this.sponsoredMessagesAvailable.shift());
                  if(!this.sponsoredMessagesAvailable.length)
                      break;
              }
          }
      }
      let promises = [];
      if(this.chat.type === ChatType.Search && false) {
          const length = history.length;
          if(reverse)
              for(let i = 0; i < length; ++i)
                  promises.push(cb(messages[i]));
          else
              for(let i = length - 1; i >= 0; --i)
                  promises.push(cb(messages[i]));
      }
      else {
          promises = messages.map(cb);
      }
      try {
          // cannot combine them into one promise
          promises.length && (await Promise.all(promises));
          await this.messagesQueuePromise;
      }
      finally {
          if(ephemeralMessages.length) {
              this.pendingEphemeralHistory = Math.max(0, this.pendingEphemeralHistory - 1);
          }
      }
      if(middleware && !middleware()) {
          return;
      }
      if(ephemeralMessages.length) {
          this.updateHasMessages();
      }
      // * have to check again, because it can be skipped above
      if(hasMessagesToRender && !this.chat.isRestricted && !this.pendingEphemeralHistory) {
          if((isEnd === null || isEnd === void 0 ? void 0 : isEnd.bottom) && this.sponsoredMessagesAvailable.length > 0) {
              Promise.all([this.getHistoryTopPromise, this.messagesQueuePromise]).then(() => {
                  this.performHistoryResult({history: [this.sponsoredMessagesAvailable.shift()]}, false);
              });
          }
          if((isEnd === null || isEnd === void 0 ? void 0 : isEnd.top) && this.chat.isBot && !this.chat.threadId) {
              void this.renderBotPlaceholder();
          }
          if((isEnd === null || isEnd === void 0 ? void 0 : isEnd.top) && shouldShowUnknownUserPlaceholder(this.peerSettings)) {
              void this.renderUnknownUserPlaceholder();
          }
      }
      const placeholderPromise = !hasMessagesToRender ? this.checkIfEmptyPlaceholderNeeded() : undefined;
      placeholderPromise && (await placeholderPromise);
      if(middleware && !middleware()) {
          return;
      }
      this.messagesQueuePromise && (await this.messagesQueuePromise);
      if(middleware && !middleware()) {
          return;
      }
      if(this.scrollable.loadedAll.top && this.messagesQueueOnRenderAdditional) {
          this.messagesQueueOnRenderAdditional();
          (_a = this.messagesQueueOnRenderAdditional) === null || _a === void 0 ? void 0 : _a.call(this); // * can set it second time
      }
      log === null || log === void 0 ? void 0 : log('performHistoryResult end');
  },
  onRenderScrollSet(state) {
      const className = 'has-sticky-dates';
      if(!this.container.classList.contains(className)) {
          const isLoading = !this.preloader.detached || !!this.historySkeleton;
          if(isLoading ||
              (state !== null && state !== void 0 ? state : (state = {
                  scrollHeight: this.scrollable.scrollSize,
                  clientHeight: this.scrollable.clientSize
              }),
                  state.scrollHeight !== state.clientHeight)) {
              /* for(const timestamp in this.dateMessages) {
                const dateMessage = this.dateMessages[timestamp];
                dateMessage.div.classList.add('is-sticky');
              } */
              const middleware = this.getMiddleware();
              const callback = () => {
                  if(!middleware())
                      return;
                  this.container.classList.add(className);
              };
              if(this.willScrollOnLoad) {
                  callback();
              }
              else {
                  setTimeout(callback, 600);
              }
              return;
          }
      }
      this.willScrollOnLoad = undefined;
  },
  requestHistory(offsetId, limit, backLimit) {
      var _a, _b;
      let offsetPeerId;
      if(typeof (offsetId) === 'string') {
          const {peerId, mid} = splitFullMid(offsetId);
          offsetPeerId = peerId;
          offsetId = mid;
      }
      if(this.chat.type === ChatType.Logs) {
          return Promise.resolve({
              cached: false,
              result: (async() => {
                  var _a, _b;
                  const {peerId} = this.chat;
                  const {items: logs, isStart, isEnd} = await backend.chats.getAdminLogs({
                      peerId,
                      query: this.inChatQuery,
                      adminPeerIds: (_a = this.committedLogsFilters) === null || _a === void 0 ? void 0 : _a.admins,
                      filter: (_b = this.committedLogsFilters) === null || _b === void 0 ? void 0 : _b.flags,
                      cursor: offsetId,
                      limit,
                      backLimit
                  });
                  return {
                      history: logs.map(log => +log.id),
                      count: logs.length,
                      messages: logs,
                      isEnd: {
                          both: isStart && isEnd,
                          bottom: isStart,
                          top: isEnd
                      }
                  };
              })()
          });
      }
      else if(this.chat.type === ChatType.Static) {
          return Promise.resolve({
              cached: true,
              result: Promise.resolve({
                  history: ((_a = this.chat.staticMessages) === null || _a === void 0 ? void 0 : _a.map(message => message.mid)) || [],
                  count: ((_b = this.chat.staticMessages) === null || _b === void 0 ? void 0 : _b.length) || 0,
                  messages: this.chat.staticMessages || [],
                  isEnd: {
                      both: true,
                      bottom: true,
                      top: true
                  }
              })
          });
      }
      else if([ChatType.Chat, ChatType.Discussion, ChatType.Saved, ChatType.Search].includes(this.chat.type)) {
          const options = Object.assign(Object.assign({}, this.chat.requestHistoryOptionsPart), {offsetPeerId, offsetId, limit, backLimit});
          return paintHistoryResult(readLocalHistoryForRequest(this.chat.getHistoryStorage(), {backLimit, limit, offsetId}), (localHit) => backend.messages.getHistory(Object.assign(Object.assign({}, options), {fetchIfWasNotFetched: !!localHit})));
      }
      else if(this.chat.type === ChatType.Pinned) {
          const options = {peerId: this.peerId, inputFilter: backend.model.input.searchFilter(SearchFilterKind.PINNED), offsetPeerId, offsetId, limit, backLimit};
          return paintHistoryResult(readLocalHistoryForRequest(this.chat.getHistoryStorage(), {backLimit, limit, offsetId}), (localHit) => backend.messages.getHistory(Object.assign(Object.assign({}, options), {fetchIfWasNotFetched: !!localHit})));
      }
      else if(this.chat.type === ChatType.Scheduled) {
          return paintScheduledHistory(getCachedScheduledMessages(this.peerId), () => scheduledMessagesStore.request(this.peerId));
      }
  },
  getHistory1(maxId, reverse, isBackLimit, additionalFullMid, justLoad) {
      const middleware = this.getMiddleware(justLoad ? undefined : () => {
          return (reverse ? this.getHistoryTopPromise : this.getHistoryBottomPromise) === waitPromise;
      });
      const result = this.getHistory(maxId, reverse, isBackLimit, additionalFullMid, justLoad, middleware);
      const waitPromise = result.then((res) => res && (res.waitPromise || res.promise));
      (reverse ? this.getHistoryTopPromise = waitPromise : this.getHistoryBottomPromise = waitPromise);
      waitPromise.then(() => {
          if(!middleware()) {
              return;
          }
          (reverse ? this.getHistoryTopPromise = undefined : this.getHistoryBottomPromise = undefined);
          if(!justLoad) {
              // preload more
              // if(!isFirstMessageRender) {
              if(this.chat.type === ChatType.Chat /*  || this.chat.type === 'discussion' */) {
                  /* const storage = this.appMessagesManager.getHistoryStorage(peerId, this.chat.threadId);
                    const isMaxIdInHistory = storage.history.indexOf(maxId) !== -1;
                    if(isMaxIdInHistory || true) { // * otherwise it is a search or jump */
                  setTimeout(() => {
                      if(reverse) {
                          this.loadMoreHistory(true, true);
                      }
                      else {
                          this.loadMoreHistory(false, true);
                      }
                  }, 0);
                  // }
              }
              // }
              // this.scrollable.onScroll();
          }
      }, (err) => {
          if(err !== PEER_CHANGED_ERROR) {
              throw err;
          }
      });
      return result;
  },
  async getHistory(maxId = EMPTY_FULL_MID, reverse = false, isBackLimit = false, additionalFullMid, justLoad = false, middleware) {
      const peerId = this.peerId;
      const isBroadcast = this.chat.isBroadcast;
      // console.time('appImManager call getHistory');
      const isInitialOpen = this.getRenderedHistory(undefined, true).length === 0;
      const pageCount = Math.min(40, windowSize.height / 40 /*  * 1.25 */ | 0);
      // Render a viewport-filling first slice (>= 18) on cold chat open so short text messages
      // fill the screen without a second pop-in fetch, capped to keep initial DOM build fast.
      const initialCount = Math.max(18, Math.min(24, Math.ceil(windowSize.height / 54) + 3));
      const realLoadCount = isInitialOpen ?
          initialCount :
          (isBroadcast ? 20 : Math.max(30, pageCount));
      let loadCount = realLoadCount;
      let backLimit = 0;
      if(isBackLimit) {
          if(isInitialOpen && reverse) {
              const half = Math.max(4, Math.ceil(initialCount / 2));
              backLimit = half;
              loadCount = half;
          }
          else {
              backLimit = loadCount;
              if(!reverse) { // if not jump
                  loadCount = 0;
              }
          }
      }
      let additionalFullMids;
      if(additionalFullMid && !isBackLimit) {
          if(this.chat.type === ChatType.Pinned) {
              additionalFullMids = [additionalFullMid];
          }
          else {
              const historyStorage = this.chat.getHistoryStorage();
              const slicedArray = historyStorage.history;
              const slice = slicedArray.slice;
              if(slice.isEnd(SliceEnd.Bottom) && !slice.isEnd(SliceEnd.Both)) {
                  const {mid, peerId} = splitFullMid(additionalFullMid);
                  const sliced = slicedArray.sliceMe(mid, 0, loadCount);
                  if(sliced) {
                      additionalFullMids = [additionalFullMid, ...sliced.slice.map((mid) => makeFullMid(peerId, mid))];
                  }
                  else {
                      additionalFullMids = slice.slice(0, loadCount).map((mid) => makeFullMid(peerId, mid));
                  }
                  // * filter last album, because we don't know is it the last item
                  for(let i = additionalFullMids.length - 1; i >= 0; --i) {
                      const message = this.chat.getMessage(additionalFullMids[i]);
                      if(backend.model.message.groupedId(message))
                          additionalFullMids.splice(i, 1);
                      else
                          break;
                  }
                  loadCount = Math.max(0, loadCount - additionalFullMids.length);
                  maxId = additionalFullMids[additionalFullMids.length - 1] || maxId;
              }
          }
      }
      /* const result = additionMsgID ?
        {history: [additionMsgID]} :
        appMessagesManager.getHistory(this.peerId, maxId, loadCount, backLimit); */
      let result = await this.requestHistory(maxId, loadCount, backLimit);
      let resultPromise;
      this.log('i vin brehnya', result, maxId, loadCount, backLimit);
      // const isFirstMessageRender = !!additionMsgID && result.cached && !appMessagesManager.getMessage(additionMsgID).grouped_id;
      // const isAdditionRender = additionMsgIds?.length && !result.cached;
      const isAdditionRender = !!(additionalFullMids === null || additionalFullMids === void 0 ? void 0 : additionalFullMids.length);
      if(isAdditionRender) {
          resultPromise = result.result;
          result = {
              cached: true,
              result: Promise.resolve({history: additionalFullMids.map((fullMid) => splitFullMid(fullMid).mid)})
          };
          // additionMsgID = 0;
      }
      this.isFirstLoad = false;
      const processResult = async(historyResult) => {
          // if((historyResult as HistoryResult).isEnd?.top) {
          //   // * synchronize bot placeholder & user premium appearance
          //   await this.managers.appProfileManager.getProfileByPeerId(peerId);
          //   // await this.setLoaded('top', true);
          // }
      };
      const sup = (historyResult) => {
          const waitForAnimation = isInitialOpen && result.cached ?
              Promise.resolve() :
              getHeavyAnimationPromise();
          return waitForAnimation.then(() => {
              return processResult(historyResult);
          }).then(() => {
              const added = !isAdditionRender && additionalFullMid;
              const history = added ? [splitFullMid(additionalFullMid).mid, ...historyResult.history] : historyResult.history;
              return this.performHistoryResult({...historyResult, history}, reverse, true);
          });
      };
      const processPromise = (_promise) => {
          const promise = Promise.resolve(_promise).then((result) => {
              if(middleware && !middleware()) {
                  throw PEER_CHANGED_ERROR;
              }
              if(justLoad) {
                  // нужно делать из-за ранней прогрузки
                  this.scrollable.onScroll();
                  // fastRaf(() => {
                  //   this.scrollable.checkForTriggers();
                  // });
                  return;
              }
              return sup(result);
          }, (err) => {
              this.log.error('getHistory error:', err);
              throw err;
          });
          return promise;
      };
      let promise, cached;
      if(!result.cached) {
          cached = false;
          promise = processPromise(result.result);
      }
      else if(justLoad) {
          // нужно делать из-за ранней прогрузки
          this.scrollable.onScroll();
          return null;
      }
      else {
          cached = true;
          promise = sup(await result.result);
      }
      const waitPromise = isAdditionRender ? processPromise(resultPromise) : promise;
      this.messagesQueueOnRenderAdditional = undefined;
      if(justLoad) {
          return null;
      }
      return {cached, promise, waitPromise};
  },
  loadMoreHistory(top, justLoad = false) {
      // this.log('loadMoreHistory', top);
      if(!this.peerId ||
          /* TEST_SCROLL || */
          this.chat.setPeerPromise ||
          this.isHeavyAnimationInProgress ||
          (top && (this.getHistoryTopPromise || this.scrollable.loadedAll.top)) ||
          (!top && (this.getHistoryBottomPromise || this.scrollable.loadedAll.bottom))) {
          return;
      }
      const history = this.getRenderedHistory('asc', true);
      if(!history.length) {
          history.push(EMPTY_FULL_MID);
      }
      if(top) {
          if(DEBUG) {
              this.log('Will load more (up) history by id:', history[0], 'maxId:', history[history.length - 1], justLoad /* , history */);
          }
          this.getHistory1(history[0], true, undefined, undefined, justLoad);
      }
      else {
          // let dialog = this.appMessagesManager.getDialogByPeerId(this.peerId)[0];
          // const historyMaxId = await this.chat.getHistoryMaxId();
          // // if scroll down after search
          // if(history.indexOf(historyMaxId) !== -1) {
          //   this.setLoaded('bottom', true);
          //   return;
          // }
          if(DEBUG) {
              this.log('Will load more (down) history by id:', history[history.length - 1], justLoad /* , history */);
          }
          this.getHistory1(history[history.length - 1], false, true, undefined, justLoad);
      }
  },
  getRenderedHistory(sort = 'desc', clearLocal, clearOutgoing = clearLocal) {
      let history = flatten(this.bubbleGroups.groups.map((group) => group.items.map((item) => this.makeFullMid(item.message))));
      if(sort === 'asc') {
          history.reverse();
      }
      if(clearLocal || clearOutgoing) {
          history = history.filter((fullMid) => {
              const {peerId, mid} = splitFullMid(fullMid);
              const isEphemeral = backend.model.message.isEphemeralId(mid) ||
                  backend.model.message.isEphemeral(this.chat.getMessageByPeer(peerId, mid));
              return ((!clearLocal || (mid > 0 && !isEphemeral)) &&
                  (!clearOutgoing || backend.model.message.clearId(mid, false) === mid));
          });
      }
      return history;
  },
  hasRenderedEphemeralMessages() {
      return this.bubbleGroups.itemsArr.some(({message}) => backend.model.message.isEphemeral(message));
  },
  getEphemeralHistoryMessages() {
      if(this.ephemeralHistoryPromise) {
          return this.ephemeralHistoryPromise;
      }
      const middleware = this.getMiddleware();
      const peerId = this.peerId;
      const generation = this.ephemeralHistoryGeneration;
      const promise = backend.messages.getEphemeralHistory({
          peerId,
          threadId: this.chat.threadId || undefined
      }).then((mids) => {
          if(!middleware() || peerId !== this.peerId) {
              return [];
          }
          this.ephemeralHistoryLoaded = generation === this.ephemeralHistoryGeneration;
          return mids
              .map((mid) => this.chat.getMessageByPeer(peerId, mid))
              .filter((message) => (backend.model.message.isEphemeral(message) &&
              this.isMessageInCurrentThread(message)));
      }).catch((err) => {
          this.log.error('load ephemeral history error', err);
          return [];
      });
      this.ephemeralHistoryPromise = promise;
      void promise.finally(() => {
          if(this.ephemeralHistoryPromise === promise) {
              this.ephemeralHistoryPromise = undefined;
          }
      });
      return promise;
  },
  loadEphemeralHistory() {
      if(this.ephemeralHistoryLoaded ||
          !this.scrollable.loadedAll.bottom ||
          !this.chatInner.parentElement ||
          (this.chat.type !== ChatType.Chat && this.chat.type !== ChatType.Discussion)) {
          return this.ephemeralHistoryPromise;
      }
      const middleware = this.getMiddleware();
      return this.getEphemeralHistoryMessages().then(async(messages) => {
          messages = messages.filter((message) => this.isMessageInCurrentThread(message));
          const scrolledDown = this.scrolledDown || this.scrollable.isScrolledToEnd;
          await Promise.all(messages.map((message) => (this.renderNewMessage(message, scrolledDown))));
          if(!middleware()) {
              return;
          }
          this.updateHasMessages();
          this.scrollable.onScroll();
      });
  },
  async setLoaded(side, value, checkPlaceholders = true) {
      const willChange = this.scrollable.loadedAll[side] !== value;
      if(!willChange) {
          return;
      }
      const log = this.log.bindPrefix('setLoaded');
      log('change', side, value);
      this.scrollable.loadedAll[side] = value;
      this.scrollable.onScroll(); // ! WARNING
      // return;
      if(value) {
          void this.loadEphemeralHistory();
      }
      if(this.scrollable.loadedAll.bottom && this.scrollable.loadedAll.top) {
          setPeerLanguageLoaded(this.peerId);
      }
      if(!checkPlaceholders) {
          return;
      }
      if(this.pendingEphemeralHistory) {
          return;
      }
      if(!this.chat.isRestricted) {
          if(side === 'bottom' && this.sponsoredMessagesAvailable.length > 0) {
              Promise.all([this.getHistoryTopPromise, this.messagesQueuePromise]).then(() => {
                  this.performHistoryResult({history: [this.sponsoredMessagesAvailable.shift()]}, false);
              });
          }
          if(side === 'bottom' && value && this.shouldShowBotforumNewTopic()) {
              return this.renderBotforumPlaceholder();
          }
          if(side === 'top' && value && this.chat.isBot && !this.chat.threadId) {
              return this.renderBotPlaceholder();
          }
          if(side === 'top' && value && shouldShowUnknownUserPlaceholder(this.peerSettings)) {
              return this.renderUnknownUserPlaceholder();
          }
      }
      return this.checkIfEmptyPlaceholderNeeded();
  },
  findFirstUnreadFullMid(readMaxId) {
      return this.getRenderedHistory('asc', true).find((fullMid) => {
          const bubble = this.getBubble(fullMid);
          return splitFullMid(fullMid).mid > readMaxId && bubble && !bubble.classList.contains('is-out');
      });
  },
  getFirstUnreadBubble(readMaxId) {
      var _a;
      if((_a = this.firstUnreadBubble) === null || _a === void 0 ? void 0 : _a.parentElement) {
          return this.firstUnreadBubble;
      }
      const fullMid = this.findFirstUnreadFullMid(readMaxId);
      return fullMid ? this.getBubble(fullMid) : undefined;
  },
  shouldJumpToEndInsteadOfUnread(readMaxId) {
      const bubble = this.getFirstUnreadBubble(readMaxId);
      return !!bubble && bubble.getBoundingClientRect().top <= this.chat.bubblesViewport.getBoundingClientRect().bottom;
  },
  async setUnreadDelimiter() {
      if(!(this.chat.type === ChatType.Chat || this.chat.type === ChatType.Discussion)) {
          return;
      }
      if(this.attachedUnreadBubble) {
          return;
      }
      // * the aggregated monoforum admin view has no single unread cursor to draw a delimiter for
      if(this.chat.isMonoforum && this.chat.canManageDirectMessages && !this.chat.monoforumThreadId) {
          return;
      }
      const middleware = this.getMiddleware();
      const {peerId, threadId, monoforumThreadId} = this.chat;
      const historyMaxId = this.chat.getHistoryMaxId();
      const readMaxId = await backend.messages.getReadMaxIdIfUnread(peerId, threadId || monoforumThreadId);
      if(!readMaxId || !middleware())
          return;
      const firstUnreadFullMid = this.findFirstUnreadFullMid(readMaxId);
      if(!firstUnreadFullMid) {
          return;
      }
      const firstUnreadMid = splitFullMid(firstUnreadFullMid).mid;
      const bubble = this.getBubble(peerId, firstUnreadMid);
      if(!bubble) {
          return;
      }
      if(this.firstUnreadBubble && this.firstUnreadBubble !== bubble) {
          this.firstUnreadBubble.classList.remove('is-first-unread');
          this.firstUnreadBubble = null;
      }
      if(firstUnreadMid !== historyMaxId) {
          bubble.classList.add('is-first-unread');
      }
      this.firstUnreadBubble = bubble;
      this.attachedUnreadBubble = true;
  },
  updateUnreadByDialog() {
      const historyStorage = this.chat.getHistoryStorage();
      const maxId = this.peerId === backend.session.peekMyId() ? historyStorage.readMaxId : historyStorage.readOutboxMaxId;
      for(const mid of this.unreadOut) {
          if(mid > 0 && mid <= maxId) {
              const fullMid = makeFullMid(this.peerId, mid);
              const bubble = this.getBubble(fullMid);
              if(!bubble) {
                  continue;
              }
              this.unreadOut.delete(mid);
              if(bubble.classList.contains('is-outgoing') || bubble.classList.contains('is-error')) {
                  continue;
              }
              this.setBubbleSendingStatus(bubble, 'read');
          }
      }
  },
  restoreUgramDeletedMessages() {
      if(!appSettings.ugram?.history.keepDeletedMessages) {
          return;
      }
      const peerId = this.peerId;
      const middleware = this.getMiddleware();
      const readyPromise = this.scrollable.loadedAll.bottom ?
          Promise.resolve() :
          (this.chat.setPeerPromise ? Promise.resolve(this.chat.setPeerPromise) : Promise.resolve());
      Promise.all([
          readyPromise,
          backend.localHistory.getPreservedMessages(peerId)
      ]).then(([, messages]) => {
          if(!middleware() || this.peerId !== peerId || !messages?.length) {
              return;
          }
          const missing = messages.filter((message) => {
              if(!this.matchesCurrentThread(message)) {
                  return false;
              }
              return !this.getBubble(makeFullMid(message));
          });
          if(!missing.length) {
              return;
          }
          missing.sort((a, b) => (b.mid || 0) - (a.mid || 0));
          return this.performHistoryResult({history: missing}, true).then(() => {
              if(middleware()) {
                  this.updateHasMessages();
              }
          });
      }).catch(noop);
  }
};
