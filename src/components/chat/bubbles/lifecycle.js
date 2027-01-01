import animationIntersector from '@components/animationIntersector';
import BubbleGroups from '@components/chat/bubbleGroups';
import mountChatBubbleList from '@components/chat/bubbleListVue';
import {ChatType} from '@components/chat/chatType';
import {detachHistorySkeleton} from '@components/chat/historySkeleton';
import {decorateUgramShadowHide, markBubbleUgramDeleted, syncGroupedDeletedBubbles} from '@components/chat/ugramHistory';
import PeerTitle from '@components/peerTitle';
import {getCurrentNewMediaPopup} from '@components/popups/newMedia';
import {getTransition} from '@config/transitions';
import {cancelAnimationByKey} from '@helpers/animation';
import getParents from '@helpers/dom/getParents';
import positionElementByIndex from '@helpers/dom/positionElementByIndex';
import SuperIntersectionObserver from '@helpers/dom/superIntersectionObserver';
import whichChild from '@helpers/dom/whichChild';
import liteMode from '@helpers/liteMode';
import namedPromises from '@helpers/namedPromises';
import formatNumber from '@helpers/number/formatNumber';
import deepEqual from '@helpers/object/deepEqual';
import {splitDeepPath} from '@helpers/object/setDeepProperty';
import {fastRaf} from '@helpers/schedulers';
import debounce from '@helpers/schedulers/debounce';
import pause from '@helpers/schedulers/pause';
import {getHeavyAnimationPromise, interruptHeavyAnimation} from '@hooks/useHeavyAnimationCheck';
import {appSettings} from '@stores/appSettings';
import {tryPatchMessageBubbleInPlace} from '@components/chat/bubbles/inPlaceEdit';
import {DO_NOT_UPDATE_MESSAGE_VIEWS, GLOBAL_MIDS, ensureAdminLogResolver, getBubbleFullMid, getResolveAdminLog, makeFullMid, splitFullMid} from '@components/chat/bubbles/shared';
import backend, {BACKEND_EVENTS} from '@backend';
import {ChatRight} from '@backend/model';

export const BubblesLifecycleMixin = {
  constructBubbles() {
      const shell = this.bubbleListShell = mountChatBubbleList();
      this.container = shell.container;
      this.chatInner = shell.chatInner;
      this.remover = shell.remover;
      this.floatingSeparatorsContainer = shell.floatingSeparatorsContainer;
      this.scrollableContainer = shell.scrollableContainer;
      this.setScroll();
  },
  constructPeerHelpers() {
      // will call when message is sent (only 1)
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.HISTORY_APPEND, async({storageKey, message}) => {
          if(storageKey !== this.chat.messagesStorageKey || this.chat.type === ChatType.Scheduled || this.chat.type === ChatType.Static || this.chat.type === ChatType.Logs || this.chat.type === ChatType.Pinned)
              return;
          if(liteMode.isAvailable('chat_background')) {
              this.updateGradient = true;
          }
          if(this.chat.isBotforum && !this.chat.threadId && backend.model.message.isRegular(message) && backend.model.message.isOut(message)) {
              const botforumThreadId = backend.model.message.threadId(message, {isBotforum: true});
              if(botforumThreadId) {
                  this.chat.setPeer({
                      peerId: this.peerId,
                      threadId: botforumThreadId
                  });
                  return;
              }
          }
          if(this.chat.threadId && backend.model.message.threadId(message, {isForum: this.chat.isForum}) !== this.chat.threadId) {
              return;
          }
          // * if user sent a message inside a thread, do not scroll to it in a chat below
          if(!this.chat.threadId &&
              this.chat.appImManager.chats.some((chat) => this.chat !== chat && chat.peerId === this.peerId && chat.threadId)) {
              this.renderNewMessage(message);
              return;
          }
          if(!this.scrollable.loadedAll.bottom) {
              this.chat.setMessageId();
          }
          else {
              this.renderNewMessage(message, true);
          }
          this.updateHasMessages();
      }));
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.HISTORY_MULTIAPPEND, (message) => {
          if(this.peerId !== message.peerId || this.chat.type === ChatType.Scheduled || this.chat.type === ChatType.Static || this.chat.type === ChatType.Logs || this.chat.type === ChatType.Pinned)
              return;
          this.renderNewMessage(message);
          this.updateHasMessages();
      }));
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.EPHEMERAL_HISTORY_APPEND, ({storageKey, message}) => {
          if(storageKey !== this.chat.messagesStorageKey ||
              (this.chat.type !== ChatType.Chat && this.chat.type !== ChatType.Discussion) ||
              !this.isMessageInCurrentThread(message)) {
              return;
          }
          if(!this.scrollable.loadedAll.bottom || !this.chatInner.parentElement) {
              this.ephemeralHistoryLoaded = false;
              ++this.ephemeralHistoryGeneration;
              return;
          }
          if(liteMode.isAvailable('chat_background')) {
              this.updateGradient = true;
          }
          const middleware = this.getMiddleware();
          const scrolledDown = this.scrolledDown || this.scrollable.isScrolledToEnd;
          void this.renderNewMessage(message, scrolledDown).then(() => {
              if(middleware()) {
                  this.updateHasMessages();
              }
          });
      }));
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.HISTORY_DELETE, ({peerId, msgs}) => {
          if((peerId !== this.peerId && !GLOBAL_MIDS) || this.chat.type === ChatType.Scheduled || this.chat.type === ChatType.Static || this.chat.type === ChatType.Logs) {
              return;
          }
          const mids = [...msgs.keys()];
          const fullMids = mids.map((mid) => makeFullMid(peerId, mid));
          this.deleteMessagesByIds(fullMids);
          this.updateMessageReply({
              peerId,
              mids
          });
      }));
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.EPHEMERAL_HISTORY_DELETE, ({peerId, msgs}) => {
          if(peerId !== this.peerId ||
              (this.chat.type !== ChatType.Chat && this.chat.type !== ChatType.Discussion)) {
              return;
          }
          const mids = [...msgs];
          this.deleteMessagesByIds(mids.map((mid) => makeFullMid(peerId, mid)));
          this.updateMessageReply({peerId, mids});
          this.updateHasMessages();
      }));
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.HISTORY_DELETE_KEY, ({historyKey, mid}) => {
          if(this.chat.historyStorage.key !== historyKey) {
              return;
          }
          this.deleteMessagesByIds([makeFullMid(this.peerId, mid)]);
      }));
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOG_UNREAD, ({peerId}) => {
          if(peerId === this.peerId) {
              this.chat.input.setUnreadCount();
              const middleware = this.getMiddleware();
              getHeavyAnimationPromise().then(() => {
                  if(!middleware()) {
                      return;
                  }
                  this.updateUnreadByDialog();
              });
          }
      }));
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOGS_MULTIUPDATE, (dialogs) => {
          if(!dialogs.has(this.peerId) || this.chat.monoforumThreadId || this.chat.type === ChatType.Scheduled || this.chat.type === ChatType.Saved) {
              return;
          }
          this.chat.input.setUnreadCount();
      }));
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.MONOFORUM_DIALOGS_UPDATE, ({dialogs}) => {
          if(this.chat.type === ChatType.Scheduled || this.chat.type === ChatType.Saved)
              return;
          if(!dialogs.find(dialog => dialog.parentPeerId === this.peerId && dialog.peerId === this.chat.monoforumThreadId))
              return;
          this.chat.input.setUnreadCount();
      }));
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOG_NOTIFY_SETTINGS, (dialog) => {
          if(this.peerId !== dialog.peerId || this.chat.type === ChatType.Scheduled || this.chat.type === ChatType.Saved) {
              return;
          }
          this.chat.input.setUnreadCount();
      }));
      const refreshInput = async() => {
          const callbacks = await Promise.all([
              this.finishPeerChange(),
              this.chat.input.finishPeerChange({peerId: this.peerId, middleware: this.getMiddleware()})
          ]);
          callbacks.forEach((callback) => callback());
      };
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.USER_FULL_UPDATE, async(userId) => {
          var _a;
          const peerId = userId.toPeerId(false);
          if(peerId !== this.peerId) {
              return;
          }
          const middleware = this.getMiddleware();
          const fullPeer = backend.profile.peekFull(peerId);
          const {isUserBlocked, isPremiumRequired, starsAmount} = await namedPromises({
              isUserBlocked: fullPeer ? backend.model.peer.isBlocked(fullPeer) : undefined,
              isPremiumRequired: this.chat.isPremiumRequiredToContact(),
              starsAmount: backend.payments.getPeerStarsAmount({peerId})
          });
          if(!middleware())
              return;
          const wasUserBlocked = this.chat.isUserBlocked;
          const wasPremiumRequired = this.chat.isPremiumRequired;
          const wasStarsAmount = this.chat.starsAmount;
          let refreshing = false;
          // do not refresh if had no status since input is shown by default
          if(wasUserBlocked === undefined ? isUserBlocked : wasUserBlocked !== isUserBlocked) {
              this.chat.isUserBlocked = isUserBlocked;
              refreshing = true;
          }
          const hasPremiumChanged = wasPremiumRequired === undefined ? isPremiumRequired : wasPremiumRequired !== isPremiumRequired;
          const hasStarsAmountChanged = wasStarsAmount === undefined ? starsAmount : wasStarsAmount !== starsAmount;
          this.chat.isPremiumRequired = isPremiumRequired;
          this.chat.starsAmount = starsAmount;
          if(hasPremiumChanged || hasStarsAmountChanged) {
              refreshing = true;
              this.cleanupPlaceholders();
              this.checkIfEmptyPlaceholderNeeded();
          }
          if(hasStarsAmountChanged) {
              (_a = getCurrentNewMediaPopup()) === null || _a === void 0 ? void 0 : _a.setStarsAmount(starsAmount);
          }
          if(refreshing) {
              refreshInput();
          }
      }));
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.CHAT_UPDATE, async(chatId) => {
          const {peerId} = this;
          if(peerId !== chatId.toPeerId(true)) {
              return;
          }
          const middleware = this.getMiddleware();
          const chat = this.chat.peer;
          const hadRights = this.chatInner.classList.contains('has-rights');
          const hadPlainRights = this.chat.input.canSendPlain();
          const [hasRights, hasPlainRights, canEmbedLinks] = await Promise.all([
              this.chat.canSend(ChatRight.SEND_MESSAGES),
              this.chat.canSend(ChatRight.SEND_TEXT),
              this.chat.canSend(ChatRight.EMBED_LINKS)
          ]);
          if(!middleware())
              return;
          if(hadRights !== hasRights || hadPlainRights !== hasPlainRights) {
              await refreshInput();
          }
          if(!middleware())
              return;
          // reset webpage
          if((canEmbedLinks && !this.chat.input.willSendWebPage) || (!canEmbedLinks && this.chat.input.willSendWebPage)) {
              this.chat.input.lastUrl = '';
              this.chat.input.onMessageInput();
          }
          if(backend.model.peer.isForum(chat) !== this.chat.isForum && this.chat.type === ChatType.Chat) {
              this.chat.peerId = 0;
              this.chat.appImManager.setPeer({peerId});
          }
      }));
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.HISTORY_RELOAD, async(peerId) => {
          if(peerId !== this.peerId) {
              return;
          }
          this.onHistoryReload();
      }));
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.STATE_CLEARED, () => {
          this.onHistoryReload();
      }));
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.SETTINGS_UPDATED, ({key}) => {
          const settingPath = typeof key === 'string' ? splitDeepPath(key) : [];
          if(settingPath[0] === 'settings' && settingPath[1] === 'ugram' && settingPath[2] === 'filters') {
              const fullMids = this.getRenderedHistory('desc');
              for(const fullMid of fullMids) {
                  const bubble = this.getBubble(fullMid);
                  if(!bubble) {
                      continue;
                  }
                  const {peerId, mid} = splitFullMid(fullMid);
                  const message = this.chat.getMessageByPeer(peerId, mid);
                  if(message) {
                      decorateUgramShadowHide(bubble, message);
                  }
              }
          }
          if(key === 'settings.emoji.big') {
              // const middleware = this.getMiddleware();
              const fullMids = this.getRenderedHistory('desc');
              const m = fullMids.map((fullMid) => {
                  const bubble = this.getBubble(fullMid);
                  if(bubble.classList.contains('can-have-big-emoji')) {
                      const {peerId, mid} = splitFullMid(fullMid);
                      return {bubble, message: this.chat.getMessageByPeer(peerId, mid), fullMid};
                  }
              });
              // const awaited = await Promise.all(m);
              // if(!middleware()) {
              //   return;
              // }
              m.filter(Boolean).forEach(({bubble, message, fullMid}) => {
                  if(this.getBubble(fullMid) !== bubble) {
                      return;
                  }
                  this.safeRenderMessage({
                      message: message,
                      reverse: true,
                      bubble
                  });
              });
          }
      }));
      !DO_NOT_UPDATE_MESSAGE_VIEWS && this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.MESSAGES_VIEWS, (arr) => {
          if(this.chat.type === ChatType.Scheduled)
              return;
          fastRaf(() => {
              let scrollSaver;
              for(const {peerId, views, mid} of arr) {
                  if(this.peerId !== peerId && !GLOBAL_MIDS)
                      continue;
                  const bubble = this.getBubble(peerId, mid);
                  if(!bubble)
                      continue;
                  const postViewsElements = Array.from(bubble.querySelectorAll('.post-views'));
                  if(!postViewsElements.length)
                      continue;
                  const str = formatNumber(views, 1);
                  let different = false;
                  postViewsElements.forEach((postViews) => {
                      if(different || postViews.textContent !== str) {
                          if(!scrollSaver) {
                              scrollSaver = this.createScrollSaver(true);
                              scrollSaver.save();
                          }
                          different = true;
                          postViews.textContent = str;
                      }
                  });
              }
              scrollSaver === null || scrollSaver === void 0 ? void 0 : scrollSaver.restore();
          });
      }));
      this.observer = new SuperIntersectionObserver({root: this.scrollable.container});
      this.sendViewCountersDebounced = debounce(() => {
          const fullMids = [...this.viewsMids];
          this.viewsMids.clear();
          const byPeers = new Map();
          fullMids.forEach((fullMid) => {
              const {peerId, mid} = splitFullMid(fullMid);
              let mids = byPeers.get(peerId);
              if(!mids) {
                  byPeers.set(peerId, mids = []);
              }
              mids.push(mid);
          });
          byPeers.forEach((mids, peerId) => {
              backend.messages.recordViews(peerId, mids);
          });
      }, 1000, false, true);
      this.setupReadMetrics();
      // * pinned part start
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.PEER_PINNED_MESSAGES, ({peerId, mids, pinned}) => {
          if(this.chat.type !== ChatType.Pinned || peerId !== this.peerId) {
              return;
          }
          if(mids) {
              if(!pinned) {
                  this.deleteMessagesByIds(mids.map((mid) => makeFullMid(peerId, mid)));
              }
          }
      }));
      // * pinned part end
      // * scheduled part start
      const onUpdate = async() => {
          const middleware = this.getMiddleware();
          const storage = await backend.messages.getScheduledMessagesStorage(this.peerId);
          if(!middleware()) {
              return;
          }
          this.chat.topbar.setTitle(storage.size);
      };
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.SCHEDULED_NEW, (message) => {
          if(this.chat.type !== ChatType.Scheduled || message.peerId !== this.peerId)
              return;
          this.renderNewMessage(message);
          onUpdate();
      }));
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.SCHEDULED_DELETE, ({peerId, mids}) => {
          if(this.chat.type !== ChatType.Scheduled || peerId !== this.peerId)
              return;
          this.deleteMessagesByIds(mids.map((mid) => makeFullMid(peerId, mid)));
          onUpdate();
      }));
      // * scheduled part end
  },
  async onHistoryReload() {
      const {peerId} = this;
      const middleware = this.getMiddleware();
      const wasLikeGroup = this.chat.isLikeGroup;
      this.chat.isLikeGroup = await this.chat._isLikeGroup(peerId);
      if(!middleware())
          return;
      const finishPeerChange = wasLikeGroup !== this.chat.isLikeGroup && (await this.finishPeerChange());
      if(!middleware())
          return;
      // * filter local and outgoing
      const fullMids = this.getRenderedHistory('desc', true);
      const mids = fullMids.map((fullMid) => splitFullMid(fullMid).mid);
      backend.messages.reloadMessages(peerId, mids).then((messages) => {
          if(!middleware())
              return;
          const toDelete = [];
          messages.forEach((message, idx) => {
              const fullMid = fullMids[idx];
              if(message) {
                  const bubble = this.getBubble(peerId, message.mid);
                  if(!bubble)
                      return;
                  const prevMessage = bubble._ugramMessage || bubble.message;
                  if(!finishPeerChange && prevMessage && deepEqual(prevMessage, message)) {
                      return;
                  }
                  if(!finishPeerChange && tryPatchMessageBubbleInPlace({bubbles: this, bubble, message})) {
                      return;
                  }
                  this.safeRenderMessage({
                      message,
                      reverse: true,
                      bubble
                  });
              }
              else {
                  toDelete.push(fullMid);
              }
          });
          finishPeerChange === null || finishPeerChange === void 0 ? void 0 : finishPeerChange();
          if(finishPeerChange) {
              this.bubbleGroups.groups.forEach((group) => {
                  if(!this.chat.isLikeGroup) {
                      group.destroyAvatar();
                  }
                  else if(this.isAvatarNeeded(group.firstItem.message)) {
                      group.createAvatar(group.firstItem.message);
                  }
              });
          }
          this.deleteMessagesByIds(toDelete);
          this.setLoaded('top', false);
          this.setLoaded('bottom', false);
          this.scrollable.checkForTriggers();
      });
  },
  destroyBubble(bubble, animate, fullMid = getBubbleFullMid(bubble)) {
      let placeholder, canBeDeleted, wasScrollSize, padding;
      if(animate && bubble.isConnected) {
          const goodSelectors = ['.bubbles-date-group', '.bubbles-group', '.bubble'];
          canBeDeleted = [bubble, ...getParents(bubble, goodSelectors[0])].map((element, idx, arr) => {
              const length = arr.length;
              const selectors = goodSelectors.slice(0, length - idx);
              const sameKind = Array.from(arr[length - 1].parentElement.querySelectorAll(selectors.join(' ')));
              const previousSameKindElement = sameKind[sameKind.indexOf(element) - 1];
              return {
                  element,
                  parentElement: element.parentElement,
                  index: whichChild(element, false),
                  rect: element.getBoundingClientRect(),
                  previousElement: element.previousElementSibling,
                  marginBottom: parseInt(window.getComputedStyle(element).marginBottom),
                  previousSameKindElement
              };
          });
          padding = this.setTopPadding();
          wasScrollSize = this.scrollable.scrollSize;
          placeholder = document.createElement('div');
          placeholder.classList.add('bubble-delete-placeholder');
      }
      // this.log.warn('destroy bubble', bubble, mid);
      /* const mounted = this.getMountedBubble(mid);
      if(!mounted) return; */
      if(this.getBubble(fullMid) === bubble) { // have to check because can clear bubble with same id later
          delete this.bubbles[fullMid];
      }
      this.skippedMids.delete(fullMid);
      if(this.firstUnreadBubble === bubble) {
          this.firstUnreadBubble = null;
      }
      const scrollSaver = canBeDeleted && this.createScrollSaver(false);
      scrollSaver === null || scrollSaver === void 0 ? void 0 : scrollSaver.save();
      this.bubbleGroups.removeAndUnmountBubble(bubble);
      if(this.observer) {
          this.observer.unobserve(bubble, this.unreadedObserverCallback);
          this.unreaded.delete(bubble);
          this.observer.unobserve(bubble, this.unreadedContentObserverCallback);
          this.unreadedContent.delete(bubble);
          this.observer.unobserve(bubble, this.viewsObserverCallback);
          this.viewsMids.delete(fullMid);
          this.observer.unobserve(bubble, this.readMetricsObserverCallback);
          this.readMetricsBubbles.delete(bubble);
          this.observer.unobserve(bubble, this.stickerEffectObserverCallback);
          this.observer.unobserve(bubble, this.messageEffectObserverCallback);
          this.observer.unobserve(bubble, this.guestChatHintObserverCallback);
      }
      bubble.timeAppenders = bubble.timeSpan = undefined;
      if(canBeDeleted) {
          let deletingItem;
          canBeDeleted.forEach((item) => {
              if(!item.element.parentElement) {
                  deletingItem = item;
              }
          });
          const height = wasScrollSize - this.scrollable.scrollSize;
          const isDeletingOnlyBubble = deletingItem === canBeDeleted[0];
          const isGroupLastBubble = bubble.classList.contains('is-group-last');
          const isGroupFirstBubble = bubble.classList.contains('is-group-first');
          placeholder.style.cssText = `width: 100%; height: ${height}px;`;
          // top is in the remover container's coordinate system — the container fills .bubbles
          // which extends past the visible viewport via inset-block: -page-chats-padding.
          const removerRect = this.remover.parentElement.getBoundingClientRect();
          deletingItem.element.style.cssText = `position: absolute; z-index: 0; left: 0; right: 0; top: ${deletingItem.rect.top - removerRect.top}px; height: ${deletingItem.rect.height}px;`;
          this.remover.append(deletingItem.element);
          canBeDeleted.forEach((item) => {
              if(!item.element.parentElement) {
                  positionElementByIndex(item.element, item.parentElement, item.index, -1);
              }
          });
          // * if joined groups that were splitted before with this bubble, let's insert placeholder inside of a new group
          if(deletingItem.previousElement && !deletingItem.previousElement.parentElement && canBeDeleted[0].previousSameKindElement) {
              canBeDeleted[0].previousSameKindElement.after(placeholder);
          }
          else {
              positionElementByIndex(placeholder, deletingItem.parentElement, deletingItem.index, -1);
          } /*  else if(canBeDeleted[0].nextSameKindElement) {
            canBeDeleted[0].nextSameKindElement.before(placeholder);
          } */
          // if(false && isDeletingOnlyBubble && isGroupLastBubble && !isGroupFirstBubble) {
          //   canBeDeleted[1].element.after(placeholder);
          // } else if(deletingItem.previousElement?.parentElement) {
          //   deletingItem.previousElement.after(placeholder);
          // } else if(deletingItem.nextElement?.parentElement) {
          //   deletingItem.nextElement.before(placeholder);
          // } else {
          //   positionElementByIndex(placeholder, deletingItem.parentElement, deletingItem.index, -1);
          // }
          scrollSaver.restore();
          scrollSaver.save(); // * save again after moving elements
          const {duration, easing} = getTransition('standard');
          const options = {duration, fill: 'forwards', easing};
          // const contentWrapper = bubble.querySelector<HTMLElement>('.bubble-content-wrapper');
          // const bubbleDeleteKeyframe: Keyframe = {transform: 'scale(0)'};
          // const bubbleDeleteKeyframe: Keyframe = {transform: `translateX(${3 * (bubble.classList.contains('is-out') ? 1 : -1)}rem)`};
          // const avatarContainer = isDeletingOnlyBubble && isGroupLastBubble && !isGroupFirstBubble && deletingItem.parentElement.querySelector<HTMLElement>('.bubbles-group-avatar-container');
          const avatarContainer = isDeletingOnlyBubble && isGroupLastBubble && !isGroupFirstBubble && deletingItem.parentElement.querySelector('.bubbles-group-avatar');
          // const avatarForDeletion = isGroupLastBubble && isGroupFirstBubble && bubble.parentElement.querySelector<HTMLElement>('.bubbles-group-avatar');
          // false && [contentWrapper, avatarForDeletion].filter(Boolean).forEach((element) => {
          //   element.style.transformOrigin = `var(--transform-origin-inline-${bubble.classList.contains('is-out') ? 'end' : 'start'}) top`;
          // });
          // * fix jumping floating avatar when height reaches 0px
          const placeholderAnimation = placeholder.animate([{height: '0.01px', marginBottom: '0px'}], options);
          const deletionAnimation = deletingItem.element.animate([{/* filter: 'blur(8px)',  */ opacity: 0 /* , ...(isDeletingOnlyBubble ? bubbleDeleteKeyframe : {}) */}], options);
          // const bubbleDeletionAnimation = /* deletingItem !== canBeDeleted[0] &&  */false && contentWrapper.animate([bubbleDeleteKeyframe], options);
          // const avatarDeletionAnimation = false && avatarForDeletion && avatarForDeletion.animate([bubbleDeleteKeyframe], options);
          // const avatarAnimation = avatarContainer ? avatarContainer.animate([{transform: `translateY(0px)`}, {transform: `translateY(-${deletingItem.marginBottom}px)`}], {...options/* , duration: +options.duration + 2000, fill: 'auto' */}) : undefined;
          const avatarAnimation = avatarContainer ? avatarContainer.animate([{transform: `translateY(-${deletingItem.marginBottom}px)`}, {transform: `translateY(-${deletingItem.marginBottom}px)`}], options) : undefined;
          // const avatarAnimation = avatarContainer && avatarContainer.animate([{bottom: `0px`}, {bottom: `${deletingItem.marginBottom}px`}], {...options, duration: +options.duration + 200, fill: 'auto'});
          const promises = [placeholderAnimation, deletionAnimation, avatarAnimation].filter(Boolean).map((animation) => animation.finished);
          const promise = Promise.all(promises).then(() => {
              placeholder.remove();
              deletingItem.element.remove();
              avatarAnimation === null || avatarAnimation === void 0 ? void 0 : avatarAnimation.cancel();
              bubble.middlewareHelper.destroy();
              getHeavyAnimationPromise().then(() => {
                  var _a;
                  (_a = padding.unsetPadding) === null || _a === void 0 ? void 0 : _a.call(padding);
              });
          });
          this.animateSomethingWithScroll(promise, scrollSaver);
      }
      else {
          bubble.middlewareHelper.destroy();
      }
      // this.reactions.delete(mid);
  },
  deleteMessagesByIds(fullMids, permanent = true, ignoreOnScroll) {
      var _a;
      fullMids = fullMids.filter((fullMid) => {
          return !!this.getBubble(fullMid);
      });
      if(!fullMids.length) {
          return;
      }
      const rendered = this.getRenderedHistory('desc');
      const indexes = {};
      rendered.forEach((mid, idx) => indexes[mid] = idx);
      const keepDeleted = !!((_a = appSettings.ugram) === null || _a === void 0 ? void 0 : _a.history.keepDeletedMessages);
      fullMids
          .slice()
          .sort((a, b) => { var _a, _b; return ((_a = indexes[a]) !== null && _a !== void 0 ? _a : 0) - ((_b = indexes[b]) !== null && _b !== void 0 ? _b : 0); })
          .forEach((fullMid) => {
          const bubble = this.getBubble(fullMid);
          if(keepDeleted && permanent) {
              const msg = this.chat.getMessage?.(fullMid) ||
                  bubble?._ugramContext?.message ||
                  bubble?._ugramMessage ||
                  bubble?.message;
              if(msg && bubble) {
                  bubble._ugramMessage = msg;
              }
              markBubbleUgramDeleted(bubble, msg);
              return;
          }
          this.destroyBubble(bubble, permanent && liteMode.isAvailable('animations'));
      });
      this.scrollable.ignoreNextScrollEvent();
      if(permanent && this.chat.selection.isSelecting) {
          let releaseBatch;
          fullMids.forEach((fullMid) => {
              const {peerId, mid} = splitFullMid(fullMid);
              releaseBatch = this.chat.selection.deleteSelectedMids(peerId, [mid], true);
          });
          releaseBatch === null || releaseBatch === void 0 ? void 0 : releaseBatch();
      }
      animationIntersector.checkAnimations(false, this.chat.animationGroup);
      if(keepDeleted && permanent) {
          syncGroupedDeletedBubbles(this.chatInner);
      }
      this.deleteEmptyDateGroups();
      if(!ignoreOnScroll) {
          this.scrollable.onScroll();
          // this.onScroll();
      }
  },
  pollExtendedMediaMessages() {
      const mids = Array.from(this.extendedMediaMessages);
      return backend.messages.getExtendedMedia(this.peerId, mids);
  },
  setExtendedMediaMessagesPollInterval() {
      if(this.pollExtendedMediaMessagesPromise || !this.extendedMediaMessages.size) {
          return;
      }
      this.pollExtendedMediaMessagesPromise = pause(30000)
          .then(() => this.pollExtendedMediaMessages())
          .then(() => this.setExtendedMediaMessagesPollInterval());
  },
  destroyScrollable() {
      this.scrollable.destroy();
  },
  destroy() {
      // this.chat.log.error('Bubbles destroying');
      var _a, _b;
      ++this.setPeerTempId;
      (_a = this.readMetricsTracker) === null || _a === void 0 ? void 0 : _a.finalizeAll();
      detachHistorySkeleton(this);
      this.destroyResizeObserver();
      this.destroyScrollable();
      this.listenerSetter.removeAll();
      this.appWindowUnsubs.forEach((unsub) => unsub());
      (_b = this.saveReflowScrollDebounced) === null || _b === void 0 ? void 0 : _b.clearTimeout();
      this.lazyLoadQueue.clear();
      this.observer && this.observer.disconnect();
      this.stickyIntersector && this.stickyIntersector.disconnect();
      delete this.lazyLoadQueue;
      this.observer && delete this.observer;
      this.stickyIntersector && delete this.stickyIntersector;
      this.bubbleListShell.destroy();
  },
  cleanup(bubblesToo = false) {
      var _a, _b;
      this.log('cleanup');
      // Content is about to be wiped (peer switch / screen teardown) — end every read-metrics phase.
      (_a = this.readMetricsTracker) === null || _a === void 0 ? void 0 : _a.finalizeAll();
      this.readMetricsBubbles.clear();
      this.bubbles = {}; // clean it before so sponsored message won't be deleted faster on peer changing
      // //console.time('appImManager cleanup');
      this.setLoaded('top', false, false);
      this.setLoaded('bottom', false, false);
      // cancel scroll
      cancelAnimationByKey(this.scrollable.container);
      // do not wait ending of previous scale animation
      interruptHeavyAnimation();
      // if(TEST_SCROLL !== undefined) {
      //   TEST_SCROLL = TEST_SCROLL_TIMES;
      // }
      this.guestChatHintShown = false; // re-arm the guest-bot hint for the next chat-open (capped total by seenTooltips)
      this.skippedMids.clear();
      this.dateMessages = {};
      (_b = this.bubbleGroups) === null || _b === void 0 ? void 0 : _b.cleanup();
      this.bubbleGroups = new BubbleGroups(this.chat);
      this.unreadOut.clear();
      this.needUpdate = [];
      this.lazyLoadQueue.clear();
      this.renderNewPromises.clear();
      this.changedMids.clear();
      this.pendingSlowModeQueue.clear();
      // clear messages
      if(bubblesToo) {
          detachHistorySkeleton(this);
          this.scrollable.replaceChildren(this.paddingTop, this.paddingBottom);
          this.chatInner.replaceChildren();
          this.cleanupPlaceholders();
      }
      this.firstUnreadBubble = null;
      this.attachedUnreadBubble = false;
      this.batchProcessor.clear();
      this.getHistoryTopPromise = this.getHistoryBottomPromise = undefined;
      this.fetchNewPromise = undefined;
      this.updateGradient = undefined;
      this.ephemeralHistoryPromise = undefined;
      this.ephemeralHistoryLoaded = false;
      this.ephemeralHistoryGeneration = 0;
      this.pendingEphemeralHistory = 0;
      this.getSponsoredMessagePromise = undefined;
      this.sponsoredMessagesLoaded = false;
      this.sponsoredMessagesMids = [];
      this.sponsoredMessagesAvailable = [];
      if(this.stickyIntersector) {
          this.stickyIntersector.disconnect();
      }
      if(this.observer) {
          this.observer.disconnect();
          this.unreaded.clear();
          this.unreadedContent.clear();
          this.unreadedSeen.clear();
          this.unreadedContentSeen.clear();
          this.unreadedChat = undefined;
          this.readPromise = undefined;
          this.readContentPromise = undefined;
          this.viewsMids.clear();
      }
      this.middlewareHelper.clean();
      this.onAnimateLadder = undefined;
      this.resolveLadderAnimation = undefined;
      this.attachPlaceholderOnRender = undefined;
      this.emptyPlaceholderBubble = undefined;
      this.previousStickyDate = undefined;
      this.peerSettings = undefined;
      this.scrollingToBubble = undefined;
      // //console.timeEnd('appImManager cleanup');
      this.isTopPaddingSet = false;
      this.renderingMessages.clear();
      this.pendingRenderMessages?.clear?.();
      for(const bubble of this.bubblesToEject) {
          bubble.middlewareHelper?.destroy?.();
      }
      this.bubblesToEject.clear();
      for(const [newBubble, oldBubble] of this.bubblesToReplace) {
          newBubble.middlewareHelper?.destroy?.();
          oldBubble.middlewareHelper?.destroy?.();
      }
      this.bubblesToReplace.clear();
      // this.reactions.clear();
      if(this.isScrollingTimeout) {
          clearTimeout(this.isScrollingTimeout);
          this.isScrollingTimeout = 0;
      }
      this.container.classList.remove('has-sticky-dates');
      this.scrollable.cancelMeasure();
  },
  cleanupPlaceholders(bubble = this.emptyPlaceholderBubble) {
      if(bubble) {
          this.destroyBubble(bubble);
      }
  },
  deleteEmptyDateGroups() {
      var _a;
      let deleted = false;
      for(const i in this.dateMessages) {
          const dateMessage = this.dateMessages[i];
          if(dateMessage.groupsLength) {
              continue;
          }
          dateMessage.container.remove();
          (_a = this.stickyIntersector) === null || _a === void 0 ? void 0 : _a.unobserve(dateMessage.container, dateMessage.div);
          delete this.dateMessages[i];
          deleted = true;
          // * no sense in it
          /* if(dateMessage.div === this.previousStickyDate) {
            this.previousStickyDate = undefined;
          } */
      }
      if(!deleted) {
          return;
      }
      if(!Object.keys(this.dateMessages).length) {
          this.container.classList.remove('has-groups');
      }
      this.checkIfEmptyPlaceholderNeeded();
      this.setStickyDateManually();
  },
  reload() {
      this.cleanup(true);
      this.setPeer({
          peerId: this.peerId,
          type: this.chat.type,
          samePeer: true,
          sameSearch: false,
          forceIsFirstLoad: true
      });
  },
  setInChatQuery(query) {
      query = query || undefined;
      if(query === this.inChatQuery)
          return;
      this.inChatQuery = query;
      this.reload();
  },
  setLogFilters(filters) {
      filters = filters || undefined;
      if(filters === this.committedLogsFilters)
          return;
      this.committedLogsFilters = filters;
      this.reload();
  },
  async resolveAdminLog(args) {
      const promise = ensureAdminLogResolver();
      if(promise)
          await promise;
      return this.resolveAdminLogUnsafe(args);
  },
  resolveAdminLogUnsafe(args) {
      if(!getResolveAdminLog())
          return null;
      const {log} = args;
      const wrapOptions = args.noJsx !== true ? {
          lazyLoadQueue: this.lazyLoadQueue,
          middleware: args.middleware,
          customEmojiSize: this.chat.appImManager.customEmojiSize,
          animationGroup: this.chat.animationGroup
      } : undefined;
      const promises = args.noJsx !== true ? args.promises : undefined;
      const logPeerId = backend.model.participant.peerId(log);
      const isOut = logPeerId === backend.session.peekMyId();
      const entry = getResolveAdminLog()({
          channelId: this.peerId.toChatId(),
          event: log,
          isBroadcast: this.chat.isBroadcast,
          isForum: this.chat.isForum,
          peerId: logPeerId,
          isOut,
          makePeerTitle: promises ?
              (peerId) => {
                  const peerTitle = new PeerTitle;
                  promises.push(peerTitle.update({peerId}));
                  return peerTitle.element;
              } :
              () => document.createElement('span'),
          makeMessagePeerTitle: wrapOptions ?
              (peerId) => {
                  const {element, textColorProperty} = this.createTitle(peerId, wrapOptions, false);
                  element.style.color = `rgb(var(--${textColorProperty}))`;
                  return element;
              } :
              () => document.createElement('span')
      });
      return entry;
  }
};
