import {BOT_START_PARAM} from '@appManagers/constants';
import getParticipantRank from '@appManagers/utils/chats/getParticipantRank';
import {isSavedDialog} from '@appManagers/utils/dialogs/isDialog';
import animationIntersector from '@components/animationIntersector';
import {ChatType} from '@components/chat/chatType';
import {attachHistorySkeleton, detachHistorySkeleton} from '@components/chat/historySkeleton';
import {readUnreadFromDialog} from '@components/chat/localHistory';
import {toastNew} from '@components/toast';
import DEBUG from '@config/debug';
import {FocusDirection} from '@helpers/fastSmoothScroll';
import idleController from '@helpers/idleController';
import liteMode from '@helpers/liteMode';
import middlewarePromise from '@helpers/middlewarePromise';
import {fastRaf} from '@helpers/schedulers';
import pause from '@helpers/schedulers/pause';
import {SliceEnd} from '@helpers/slicedArray';
import {getHeavyAnimationPromise} from '@hooks/useHeavyAnimationCheck';
import noop from '@helpers/noop';
import apiManagerProxy from '@lib/apiManagerProxy';
import {getDialog} from '@stores/dialogs';
import {EMPTY_FULL_MID, PEER_CHANGED_ERROR, getBubbleFullMid, makeFullMid, nextQueueId, shouldShowUnknownUserPlaceholder, splitFullMid} from '@components/chat/bubbles/shared';

export const BubblesPeerSetupMixin = {
  doesUnreadFitInViewport(bubble) {
      const lastBubble = this.getLastBubble();
      if(!bubble || !lastBubble || !this.scrollable?.loadedAll?.bottom) {
          return false;
      }
      const bubbleRect = bubble.getBoundingClientRect?.();
      const lastRect = lastBubble.getBoundingClientRect?.();
      const viewportHeight = this.chat.bubblesViewport?.getBoundingClientRect?.()?.height ||
          this.scrollable.clientSize ||
          0;
      if(!bubbleRect || !lastRect || viewportHeight <= 0) {
          return false;
      }
      const unreadSpanHeight = lastRect.bottom - bubbleRect.top;
      return unreadSpanHeight > 0 && unreadSpanHeight <= Math.max(0, viewportHeight - 16);
  },
  tryToForceStartParam(middleware) {
      // start bot instantly if have messages
      const startParam = this.chat.input.startParam;
      if(startParam === undefined) {
          return;
      }
      this.chat.isStartButtonNeeded().then((isNeeded) => {
          if(!middleware() || isNeeded || this.chat.input.startParam !== startParam) {
              return;
          }
          this.chat.input.startBot();
      });
  },
  async setPeer(options) {
      var _a;
      const {samePeer, sameSearch, peerId, stack, monoforumThreadId, forceIsFirstLoad, pollOption, highlight} = options;
      let {lastMsgId, lastMsgPeerId, startParam} = options;
      const tempId = ++this.setPeerTempId;
      let lastMsgFullMid, topMessageFullMid;
      if(!peerId) {
          this.cleanup(true);
          this.preloader.detach();
          detachHistorySkeleton(this);
          return null;
      }
      const perf = performance.now();
      const log = this.log.bindPrefix('setPeer');
      log.warn('start');
      const middleware = () => {
          return this.setPeerTempId === tempId;
      };
      const m = middlewarePromise(middleware, PEER_CHANGED_ERROR);
      if(!samePeer) {
          // await pause(2000); // * test some bugs
          this.chat.onChangePeer(options, m);
      }
      /* if(samePeer && this.chat.setPeerPromise) {
        return {cached: true, promise: this.chat.setPeerPromise};
      } */
      const chatType = this.chat.type;
      if(chatType === ChatType.Scheduled || this.chat.isRestricted) {
          lastMsgFullMid = EMPTY_FULL_MID;
      }
      else if(lastMsgId) {
          lastMsgFullMid = makeFullMid(lastMsgPeerId !== null && lastMsgPeerId !== void 0 ? lastMsgPeerId : peerId, lastMsgId);
      }
      else {
          lastMsgFullMid = EMPTY_FULL_MID;
      }
      const historyStorage = this.chat.getHistoryStorage();
      if(chatType === ChatType.Pinned) {
          topMessageFullMid = historyStorage.maxId ? makeFullMid(peerId, historyStorage.maxId) : EMPTY_FULL_MID;
      }
      else if(historyStorage.searchHistory) {
          topMessageFullMid = (_a = historyStorage.searchHistory.first[0]) !== null && _a !== void 0 ? _a : EMPTY_FULL_MID;
      }
      else if(chatType !== ChatType.Static && this.chat.type !== ChatType.Logs) {
          topMessageFullMid = historyStorage.maxId ? makeFullMid(peerId, historyStorage.maxId) : EMPTY_FULL_MID;
      }
      else {
          topMessageFullMid = EMPTY_FULL_MID;
      }
      const isTarget = lastMsgFullMid !== EMPTY_FULL_MID;
      // * this one will fix topMessage for null message in history (e.g. channel comments with only 1 comment and it is a topMessage)
      /* if(chatType !== 'pinned' && topMessage && !historyStorage.history.slice.includes(topMessage)) {
        topMessage = 0;
      } */
      if(stack) {
          this.chat.appImManager.clickIfSponsoredMessage(stack.message);
      }
      let followingUnread;
      let readMaxId = 0, savedPosition, overrideAdditionMsgId;
      if(!isTarget) {
          if(!samePeer) {
              savedPosition = this.chat.appImManager.getChatSavedPosition(this.chat);
          }
          // `savedPosition` may carry only a pinned hint (no `mids`/`top`) when
          // the user left the chat scrolled to the bottom. Treat such entries
          // as "no scroll restore" — only the topbar plate consumes the hint.
          if(savedPosition === null || savedPosition === void 0 ? void 0 : savedPosition.mids) {
          }
          else if(this.chat.type === ChatType.Search) {
              lastMsgFullMid = topMessageFullMid;
          }
          else if(topMessageFullMid !== EMPTY_FULL_MID) {
              let dialog;
              if(!options.savedReaction) {
                  dialog = getDialog(peerId);
                  readMaxId = readUnreadFromDialog(dialog, historyStorage).readMaxId;
              }
              if( /* dialog.unread_count */readMaxId &&
                  (!samePeer || (sameSearch && !this.shouldJumpToEndInsteadOfUnread(readMaxId))) &&
                  (!dialog || (!isSavedDialog(dialog) && dialog.unread_count !== 1))) {
                  const foundSlice = historyStorage.history.findSliceOffset(readMaxId);
                  if(foundSlice && foundSlice.slice.isEnd(SliceEnd.Bottom)) {
                      overrideAdditionMsgId = foundSlice.slice[foundSlice.offset - 25] || foundSlice.slice[0] || readMaxId;
                  }
                  followingUnread = !isTarget;
                  lastMsgFullMid = makeFullMid(peerId, readMaxId);
              }
              else {
                  lastMsgFullMid = topMessageFullMid;
              }
          }
      }
      const isGoingToBottomEnd = lastMsgFullMid === topMessageFullMid || (lastMsgFullMid === EMPTY_FULL_MID && !followingUnread);
      const isJump = lastMsgFullMid !== topMessageFullMid /*  && overrideAdditionMsgId === undefined */;
      if(isGoingToBottomEnd && lastMsgFullMid !== EMPTY_FULL_MID) {
          const message = this.chat.getMessage(lastMsgFullMid);
          if(!message) {
              this.log('fix going to bottom end without existing message', lastMsgFullMid);
              lastMsgFullMid = EMPTY_FULL_MID;
          }
      }
      if(startParam === undefined && this.chat.isStartButtonNeeded()) {
          startParam = BOT_START_PARAM;
      }
      if(samePeer && sameSearch) {
          if(stack && lastMsgFullMid !== EMPTY_FULL_MID && stack.peerId === peerId) {
              this.followStack.push(makeFullMid(stack.peerId, stack.mid));
          }
          const mounted = await m(this.getMountedBubble(lastMsgFullMid));
          let bubble = mounted === null || mounted === void 0 ? void 0 : mounted.bubble;
          if(!bubble && this.skippedMids.has(lastMsgFullMid)) {
              bubble = this.findNextMountedBubbleByMsgId(lastMsgFullMid, false) || this.findNextMountedBubbleByMsgId(lastMsgFullMid, true);
          }
          // * `lastMsgFullMid` is the read cursor here, but we have to land on the delimiter after it
          if(followingUnread) {
              bubble = this.getFirstUnreadBubble(readMaxId) || bubble;
          }
          if(bubble) {
              if(followingUnread) {
                  if(this.doesUnreadFitInViewport(bubble)) {
                      this.scrollToEnd();
                      this.chat.dispatchEvent('setPeer', lastMsgId, true);
                  }
                  else {
                      this.scrollToBubble(bubble, 'start');
                      this.chat.dispatchEvent('setPeer', lastMsgId, false);
                  }
              }
              else if(isTarget) {
                  // * the highlight waits for the scroll to settle (iOS does the same) — otherwise it
                  // * plays while the message is still travelling
                  this.scrollToBubble(bubble, 'center', undefined, undefined, highlight).then(() => {
                      if(!middleware())
                          return;
                      this.highlightBubble(bubble, highlight);
                      this.highlightBubblePollAnswer(bubble, lastMsgFullMid, pollOption);
                  });
                  this.chat.dispatchEvent('setPeer', lastMsgId, false);
              }
              else if(topMessageFullMid !== EMPTY_FULL_MID && !isJump) {
                  // log('will scroll down', this.scroll.scrollTop, this.scroll.scrollHeight);
                  // scrollable.setScrollTopSilently(scrollable.scrollHeight);
                  this.scrollToEnd();
                  this.chat.dispatchEvent('setPeer', lastMsgId, true);
              }
              if(startParam !== undefined) {
                  this.chat.input.setStartParam(startParam);
                  this.tryToForceStartParam(middleware);
              }
              if(options.mediaTimestamp) {
                  getHeavyAnimationPromise().then(() => {
                      this.playMediaWithTimestampAndMid({
                          lastMsgFullMid,
                          middleware,
                          mediaTimestamp: options.mediaTimestamp
                      });
                  });
              }
              // * set draft if already in this peer
              if(options.text) {
                  this.managers.appDraftsManager.setDraft(this.peerId, this.chat.threadId, options.text);
              }
              return null;
          }
      }
      else {
          if(this.peerId) { // * set new queue id if new peer (setting not from 0)
              this.lazyLoadQueue.queueId = nextQueueId();
              this.managers.apiFileManager.setQueueId(this.chat.bubbles.lazyLoadQueue.queueId);
          }
          this.followStack.length = 0;
          this.passEntities = {
              messageEntityBotCommand: this.chat.isAnyGroup || this.chat.isBot
          };
      }
      if(DEBUG) {
          log('setPeer peerId:', peerId, historyStorage, lastMsgFullMid, topMessageFullMid);
      }
      // add last message, bc in getHistory will load < max_id
      const additionalMid = isJump || [ChatType.Search, ChatType.Scheduled].includes(chatType) || this.chat.isRestricted ? undefined : overrideAdditionMsgId !== null && overrideAdditionMsgId !== void 0 ? overrideAdditionMsgId : splitFullMid(topMessageFullMid).mid;
      const additionalFullMid = additionalMid ? makeFullMid(peerId, additionalMid) : undefined;
      let maxBubbleFullMid = EMPTY_FULL_MID;
      if(samePeer) {
          const el = this.getBubbleByPoint('bottom'); // ! this may not work if being called when chat is hidden
          // this.chat.log('[PM]: setCorrectIndex: get last element perf:', performance.now() - perf, el);
          if(el) {
              maxBubbleFullMid = getBubbleFullMid(el);
          }
          if(!maxBubbleFullMid) {
              const rendered = this.getRenderedHistory('desc', true);
              maxBubbleFullMid = rendered[0] || EMPTY_FULL_MID;
          }
          if(forceIsFirstLoad)
              this.isFirstLoad = true;
      }
      else {
          this.isFirstLoad = true;
          this.destroyResizeObserver();
      }
      const oldChatInner = this.chatInner;
      const oldPlaceholderBubble = this.emptyPlaceholderBubble;
      this.cleanup();
      const chatInner = this.chatInner = document.createElement('div');
      if(samePeer) {
          chatInner.className = oldChatInner.className;
          chatInner.classList.remove('disable-hover', 'is-scrolling');
      }
      else {
          chatInner.classList.add('bubbles-inner');
      }
      this.lazyLoadQueue.lock();
      const canScroll = samePeer && sameSearch;
      // const haveToScrollToBubble = (topMessage && (isJump || samePeer)) || isTarget;
      const haveToScrollToBubble = canScroll || (topMessageFullMid !== EMPTY_FULL_MID && isJump) || isTarget;
      const fromUp = maxBubbleFullMid !== EMPTY_FULL_MID && (lastMsgFullMid === EMPTY_FULL_MID /*  || lastMsgId < 0 */ || (await (async() => {
          const historyStorage = this.chat.getHistoryStorage();
          const slicedArray = historyStorage.searchHistory || historyStorage.history;
          if(slicedArray === historyStorage.searchHistory) {
              const lastIndex = slicedArray.first.indexOf(lastMsgFullMid);
              const maxIndex = slicedArray.first.indexOf(maxBubbleFullMid);
              return lastIndex < maxIndex;
          }
          else {
              return splitFullMid(maxBubbleFullMid).mid < splitFullMid(lastMsgFullMid).mid;
          }
      })()));
      const scrollFromDown = !fromUp && canScroll;
      const scrollFromUp = !scrollFromDown && fromUp && canScroll /*  && (samePeer || forwardingUnread) */;
      this.willScrollOnLoad = scrollFromDown || scrollFromUp;
      this.setPeerOptions = {
          lastMsgFullMid,
          topMessageFullMid,
          savedPosition
      };
      if(this.chat.isBroadcast && this.chat.type === ChatType.Chat /*  && false */) {
          this.loadSponsoredMessages();
      }
      if(!samePeer) {
          this.ranks = undefined;
          this.processRanks = undefined;
          this.canShowRanks = false;
          let canShowRanks = this.chat.isMegagroup, chatId = this.peerId.toChatId();
          if(this.chat.type === ChatType.Saved && !this.chat.threadId.isUser()) {
              const chat = apiManagerProxy.getChat(chatId = this.chat.threadId.toChatId());
              canShowRanks = (chat === null || chat === void 0 ? void 0 : chat._) === 'channel';
          }
          if(canShowRanks) {
              this.canShowRanks = true;
              const processRanks = this.processRanks = new Set();
              const setRanksPromise = this.managers.appProfileManager.getParticipants({
                  id: chatId,
                  filter: {_: 'channelParticipantsAdmins'},
                  limit: 100
              }).then((channelParticipants) => {
                  if(this.processRanks !== processRanks) {
                      return;
                  }
                  const participants = channelParticipants.participants;
                  this.ranks = new Map();
                  participants.forEach((participant) => {
                      const rank = getParticipantRank(participant);
                      this.ranks.set(participant.user_id.toPeerId(), rank);
                  });
                  getHeavyAnimationPromise().then(() => {
                      if(this.processRanks !== processRanks) {
                          return;
                      }
                      processRanks.forEach((callback) => callback());
                      this.processRanks = undefined;
                  });
              }, (err) => {
                  if(err.type !== 'CHAT_ADMIN_REQUIRED') {
                      this.log.error('ranks error', err);
                  }
                  this.ranks = new Map();
              });
          }
      }
      const finishPeerChangeOptions = {
          peerId,
          isTarget,
          isJump,
          lastMsgId,
          startParam,
          middleware,
          text: options.text,
          entities: options.entities
      };
      const hasSavedMids = Boolean(savedPosition === null || savedPosition === void 0 ? void 0 : savedPosition.mids);
      // Kick off history fetch before synchronous `finishPeerChange` UI work so worker
      // IPC / storage lookup overlaps with topbar, bubbles, and composer peer setup.
      const historyRequestPromise = !hasSavedMids ?
          m(this.getHistory1(!isJump && !additionalFullMid && lastMsgFullMid === topMessageFullMid ? EMPTY_FULL_MID : lastMsgFullMid, true, isJump, additionalFullMid)) :
          null;
      if(!samePeer) {
          this.chat.finishPeerChange(finishPeerChangeOptions);
      }
      let result;
      if(!hasSavedMids) {
          result = await historyRequestPromise;
      }
      else {
          result = {
              promise: Promise.resolve().then(() => {
                  return this.performHistoryResult({history: savedPosition.mids}, true, true);
              }),
              cached: true,
              waitPromise: Promise.resolve()
          };
      }
      this.setPeerCached = result.cached;
      log.warn('got history'); // warning
      const {promise, cached} = result;
      let attachedSkeleton;
      if(!cached && !samePeer) {
          // Flip the staging-slot wallpaper that `finishPeerChange` prepared, in the same sync
          // block as clearing the old bubbles — but only if this chat container is already active
          // on screen (an offscreen cold swap reveals its wallpaper atomically on tab activation).
          if(!this.chat.container || this.chat.container.classList.contains('active')) {
              this.chat.revealPreparedBackground();
          }
          this.scrollable.replaceChildren(this.paddingTop, this.paddingBottom);
          attachedSkeleton = attachHistorySkeleton(this);
      }
      animationIntersector.lockGroup(this.chat.animationGroup);
      const setPeerPromise = m(promise).then(async() => {
          var _a, _b;
          log.warn('promise fulfilled');
          const mountedByLastMsgId = haveToScrollToBubble ? await m(lastMsgFullMid !== EMPTY_FULL_MID ? this.getMountedBubble(lastMsgFullMid) : {bubble: this.getLastBubble()}) : undefined;
          if(cached && !samePeer) {
              log.warn('peer change already finished');
          }
          this.preloader.detach();
          detachHistorySkeleton(this);
          if(this.resolveLadderAnimation) {
              this.resolveLadderAnimation();
              this.resolveLadderAnimation = undefined;
          }
          this.setPeerCached = undefined;
          const scrollable = this.scrollable;
          scrollable.lastScrollDirection = 0;
          scrollable.lastScrollPosition = 0;
          // Flip the staged wallpaper sync with bubbles mount when this chat is already active;
          // offscreen cold swaps flip on activation so the previous chat never flashes the new bg.
          if(!this.chat.container || this.chat.container.classList.contains('active')) {
              this.chat.revealPreparedBackground();
          }
          scrollable.replaceChildren(this.paddingTop, chatInner, this.paddingBottom);
          this.updateHasMessages?.();
          this.observeChatInnerResize();
          if(oldPlaceholderBubble) {
              this.cleanupPlaceholders(oldPlaceholderBubble);
          }
          (_a = this.attachPlaceholderOnRender) === null || _a === void 0 ? void 0 : _a.call(this);
          if(!isTarget && this.chat.isPinnedMessagesNeeded()) {
              (_b = this.chat.topbar.pinnedMessage) === null || _b === void 0 ? void 0 : _b.setCorrectIndex(0);
          }
          this.container.classList.toggle('has-groups', !!Object.keys(this.dateMessages).length);
          log.warn('mounted chat', this.chatInner === chatInner, this.chatInner.parentElement, performance.now() - perf);
          animationIntersector.unlockGroup(this.chat.animationGroup);
          // fastRaf(() => {
          this.lazyLoadQueue.unlock();
          // });
          const afterSetPromise = Promise.all([
              setPeerPromise,
              getHeavyAnimationPromise()
          ]);
          let unreadFitsInViewport = false;
          // if(dialog && lastMsgID && lastMsgID !== topMessage && (this.bubbles[lastMsgID] || this.firstUnreadBubble)) {
          if(savedPosition === null || savedPosition === void 0 ? void 0 : savedPosition.mids) {
              scrollable.setScrollPositionSilently(savedPosition.top);
          }
          else if(haveToScrollToBubble) {
              let unsetPadding;
              if(scrollFromDown) {
                  this.setScrollToBottomSilently();
              }
              else if(scrollFromUp) {
                  const set = this.setTopPadding();
                  if(set.isPaddingNeeded) {
                      unsetPadding = set.unsetPadding;
                  }
                  scrollable.setScrollPositionSilently(0);
              }
              // const mountedByLastMsgId = lastMsgId ? this.getMountedBubble(lastMsgId) : {bubble: this.getLastBubble()};
              let bubble = (followingUnread && this.firstUnreadBubble) || (mountedByLastMsgId === null || mountedByLastMsgId === void 0 ? void 0 : mountedByLastMsgId.bubble);
              const foundTarget = !!(bubble === null || bubble === void 0 ? void 0 : bubble.parentElement);
              if(!foundTarget) {
                  bubble = this.findNextMountedBubbleByMsgId(lastMsgFullMid, false) || this.findNextMountedBubbleByMsgId(lastMsgFullMid, true);
              }
              let promise;
              // ! sometimes there can be no bubble
              if(bubble) {
                  const lastBubble = this.getLastBubble();
                  unreadFitsInViewport = followingUnread && this.doesUnreadFitInViewport(bubble);
                  const position = unreadFitsInViewport ?
                      'end' :
                      (followingUnread ? 'start' : (!isJump && !isTarget && lastBubble === bubble ? 'end' : 'center'));
                  const willHighlight = !followingUnread && isTarget && foundTarget;
                  const isEndPin = unreadFitsInViewport || (position === 'end' && lastBubble === bubble);
                  if(isEndPin && !samePeer) {
                      this.setScrollToBottomSilently();
                  }
                  else if(isEndPin && samePeer) {
                      promise = this.scrollToEnd();
                  }
                  else {
                      promise = this.scrollToBubble(unreadFitsInViewport ? lastBubble : bubble, position, !samePeer ? FocusDirection.Static : undefined, undefined, willHighlight ? highlight : undefined);
                  }
                  if(willHighlight) {
                      // * after the scroll settles, see the same-peer branch above
                      promise.then(() => {
                          if(!middleware())
                              return;
                          this.highlightBubble(bubble, highlight);
                          this.highlightBubblePollAnswer(bubble, lastMsgFullMid, pollOption);
                      });
                  }
              }
              if(isTarget && !foundTarget) {
                  afterSetPromise.then(() => {
                      toastNew({langPackKey: 'MessageNotFound'});
                  });
              }
              if(unsetPadding) {
                  (promise || Promise.resolve()).then(() => {
                      unsetPadding();
                  });
              }
          }
          else {
              this.setScrollToBottomSilently();
          }
          const shouldPinToBottom = !(savedPosition === null || savedPosition === void 0 ? void 0 : savedPosition.mids) &&
              (!haveToScrollToBubble || unreadFitsInViewport || (!followingUnread && !isTarget && isGoingToBottomEnd));
          scrollable.updateThumb(scrollable.lastScrollPosition);
          // if(!cached) {
          this.onRenderScrollSet();
          // }
          this.onScroll();
          void this.loadEphemeralHistory();
          afterSetPromise.then(() => {
              if(!middleware()) {
                  return;
              }
              if(shouldPinToBottom && !this.scrollingToBubble) {
                  this.pinToBottomIfAtEnd();
              }
              // scrollable.checkForTriggers();
              scrollable.onScroll(); // * have to refresh scroll position, not just check with previous position
              if(shouldPinToBottom) {
                  fastRaf(() => {
                      if(!middleware() || this.scrollingToBubble) {
                          return;
                      }
                      this.pinToBottomIfAtEnd();
                  });
              }
              if(options.mediaTimestamp !== undefined) {
                  // ! :(
                  const p = cached && !samePeer && liteMode.isAvailable('animations') && this.chat.appImManager.chats.length > 1 ?
                      pause(400) :
                      Promise.resolve();
                  p.then(() => {
                      return this.playMediaWithTimestampAndMid({
                          lastMsgFullMid,
                          middleware,
                          mediaTimestamp: options.mediaTimestamp
                      });
                  });
              }
              this.tryToForceStartParam(middleware);
              // if(cached) {
              // this.onRenderScrollSet();
              // }
          });
          this.chat.dispatchEvent('setPeer', lastMsgId, !isJump);
          Promise.all([
              this.setFetchReactionsInterval(afterSetPromise),
              this.setFetchHistoryInterval({
                  afterSetPromise,
                  samePeer,
                  savedPosition
              })
          ]).then(() => {
              log('scrolledAllDown:', scrollable.loadedAll.bottom);
              if(scrollable.loadedAll.bottom && topMessageFullMid !== EMPTY_FULL_MID && !this.unreaded.size) {
                  this.onScrolledAllDown();
              }
          });
          if(chatType === ChatType.Chat && !this.chat.isForumTopic) {
              const dialog = await m(monoforumThreadId ?
                  this.managers.monoforumDialogsStorage.getDialogByParent(peerId, monoforumThreadId) :
                  this.managers.appMessagesManager.getDialogOnly(peerId));
              if(dialog === null || dialog === void 0 ? void 0 : dialog.pFlags.unread_mark) {
                  this.managers.appMessagesManager.markDialogUnread({peerId, monoforumThreadId: this.chat.monoforumThreadId, read: true});
              }
          }
          // this.chatInner.classList.remove('disable-hover', 'is-scrolling'); // warning, performance!
      }).catch((err) => {
          const isPeerChanged = err === PEER_CHANGED_ERROR || !middleware();
          if(!isPeerChanged) {
              log.error('setPeer promise error:', err);
          }
          if(!isPeerChanged || !this.peerId || !this.historySkeleton || this.historySkeleton === attachedSkeleton) {
              this.preloader.detach();
              detachHistorySkeleton(this);
          }
          if(!isPeerChanged || !this.peerId) {
              this.setPeerCached = undefined;
              animationIntersector.unlockGroup(this.chat.animationGroup);
              this.lazyLoadQueue.unlock();
          }
          if(isPeerChanged) {
              return;
          }
          throw err;
      });
      return {cached, promise: setPeerPromise};
  },
  async setFetchReactionsInterval(afterSetPromise) {
      const middleware = this.getMiddleware();
      const needReactionsInterval = this.chat.isChannel;
      if(!needReactionsInterval) {
          this.refreshReactionsNow = undefined;
          return;
      }
      let timer = 0;
      let inFlight = false;
      const clearTimer = () => {
          if(timer) {
              clearTimeout(timer);
              timer = 0;
          }
      };
      const isChatActiveAndForeground = () => {
          if(!middleware() || idleController.isIdle) {
              return false;
          }
          const container = this.chat.container;
          if(container && (container.classList.contains('is-warm-parked') || !container.classList.contains('active'))) {
              return false;
          }
          return true;
      };
      const scheduleNext = (delay = 10e3) => {
          clearTimer();
          if(!middleware()) {
              return;
          }
          timer = window.setTimeout(() => {
              timer = 0;
              fetchReactions();
          }, delay);
      };
      const fetchReactions = () => {
          if(!middleware()) {
              return;
          }
          if(!isChatActiveAndForeground()) {
              // Pause network polling while idle or parked; resume hook will refresh immediately.
              return;
          }
          if(inFlight) {
              return;
          }
          const rendered = this.getRenderedHistory(undefined, true);
          const map = new Map();
          for(const fullMid of rendered) {
              let message = this.chat.getMessage(fullMid);
              if(!message)
                  continue;
              if(message._ === 'message') {
                  message = apiManagerProxy.getGroupsFirstMessage(message);
              }
              if(!message)
                  continue;
              const {peerId, mid} = message;
              let mids = map.get(peerId);
              if(!mids) {
                  map.set(peerId, mids = new Set());
              }
              mids.add(mid);
          }
          const promises = [];
          for(const [peerId, midsSet] of map.entries()) {
              const allMids = [...midsSet];
              for(let i = 0; i < allMids.length; i += 50) {
                  const chunk = allMids.slice(i, i + 50);
                  promises.push(this.managers.appReactionsManager.getMessagesReactions(peerId, chunk).catch(noop));
              }
          }
          if(!promises.length) {
              scheduleNext(10e3);
              return;
          }
          inFlight = true;
          Promise.all(promises).catch(noop).finally(() => {
              inFlight = false;
              scheduleNext(10e3);
          });
      };
      this.refreshReactionsNow = () => {
          if(!middleware()) {
              return;
          }
          clearTimer();
          fetchReactions();
      };
      const onIdleChange = (idle) => {
          if(!idle && isChatActiveAndForeground()) {
              this.refreshReactionsNow?.();
          } else if(idle) {
              clearTimer();
          }
      };
      idleController.addEventListener('change', onIdleChange);
      middleware.onClean(() => {
          clearTimer();
          idleController.removeEventListener('change', onIdleChange);
          this.refreshReactionsNow = undefined;
      });
      Promise.all([afterSetPromise, getHeavyAnimationPromise(), pause(300)]).then(() => {
          fetchReactions();
      });
  },
  async setFetchHistoryInterval({afterSetPromise, savedPosition, samePeer}) {
      const peerId = this.peerId;
      if(peerId.isUser()) {
          return;
      }
      const middleware = this.getMiddleware();
      const needFetchInterval = await this.managers.appMessagesManager.isFetchIntervalNeeded(peerId);
      const needFetchNew = !!(savedPosition === null || savedPosition === void 0 ? void 0 : savedPosition.mids) || needFetchInterval;
      if(!needFetchNew) {
          return;
      }
      await afterSetPromise;
      if(!middleware()) {
          return;
      }
      const chatId = peerId.toChatId();
      let subscribed = false;
      let parkSuspended = false;
      const syncSubscription = () => {
          const shouldSubscribe = middleware() && !parkSuspended && !idleController.isIdle && !this.chat?.container?.classList?.contains('is-warm-parked');
          if(shouldSubscribe && !subscribed) {
              subscribed = true;
              this.managers.apiUpdatesManager.subscribeToChannelUpdates(chatId);
          } else if(!shouldSubscribe && subscribed) {
              subscribed = false;
              this.managers.apiUpdatesManager.unsubscribeFromChannelUpdates(chatId);
          }
      };
      this.setChannelUpdatesSuspended = (suspended) => {
          parkSuspended = Boolean(suspended);
          syncSubscription();
      };
      idleController.addEventListener('change', syncSubscription);
      middleware.onClean(() => {
          idleController.removeEventListener('change', syncSubscription);
          this.setChannelUpdatesSuspended = undefined;
          if(subscribed) {
              subscribed = false;
              this.managers.apiUpdatesManager.unsubscribeFromChannelUpdates(chatId);
          }
      });
      syncSubscription();
      // return;
      // this.setLoaded('bottom', false);
      // this.scrollable.checkForTriggers();
      // if(!needFetchInterval) {
      //   return;
      // }
      // const f = () => {
      //   this.fetchNewPromise = new Promise<void>(async(resolve) => {
      //     if(!middleware() || !(await this.managers.appMessagesManager.isFetchIntervalNeeded(peerId))) {
      //       resolve();
      //       return;
      //     }
      //     this.managers.appMessagesManager.getNewHistory(peerId, this.chat.threadId).then((result) => {
      //       if(!middleware() || !result) {
      //         resolve();
      //         return;
      //       }
      //       const {isBottomEnd} = result;
      //       if(this.scrollable.loadedAll.bottom && this.scrollable.loadedAll.bottom !== isBottomEnd) {
      //         this.setLoaded('bottom', isBottomEnd);
      //         this.onScroll();
      //       }
      //       setTimeout(f, 30e3);
      //       resolve();
      //     });
      //   }).finally(() => {
      //     this.fetchNewPromise = undefined;
      //   });
      // };
      // if(samePeer) {
      //   setTimeout(f, 30e3);
      // } else {
      //   f();
      // }
  },
  onScrolledAllDown() {
      if(this.chat.isPreview)
          return;
      if(this.chat.type === ChatType.Chat || this.chat.type === ChatType.Discussion) {
          const {peerId, threadId, monoforumThreadId} = this.chat;
          const runRead = () => {
              if(
                  this.chat.peerId !== peerId ||
                  this.chat.threadId !== threadId ||
                  this.chat.monoforumThreadId !== monoforumThreadId
              ) {
                  return;
              }
              const historyMaxId = this.chat.getHistoryMaxId();
              this.managers.appMessagesManager.readHistory({
                  peerId,
                  maxId: historyMaxId,
                  threadId,
                  monoforumThreadId,
                  force: true
              });
          };
          if(idleController.isIdle) {
              const middleware = this.getMiddleware();
              idleController.getFocusPromise().then(() => {
                  if(!middleware()) {
                      return;
                  }
                  runRead();
              });
              return;
          }
          runRead();
      }
  },
  async setPeerSettings(peerId, peerSettings) {
      if(this.peerId !== peerId)
          return;
      this.peerSettings = peerSettings;
      if(shouldShowUnknownUserPlaceholder(peerSettings)) {
          this.cleanupPlaceholders();
          this.renderUnknownUserPlaceholder();
      }
  }
};
