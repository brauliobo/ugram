import animationIntersector from '@components/animationIntersector';
import showTooltip from '@components/tooltip';
import {USE_VIDEO_OBSERVER} from '@components/wrappers/video';
import DEBUG from '@config/debug';
import {getAppWindow} from '@helpers/appWindow';
import {simulateClickEvent} from '@helpers/dom/clickEvent';
import findUpClassName from '@helpers/dom/findUpClassName';
import isInDOM from '@helpers/dom/isInDOM';
import safePlay from '@helpers/dom/safePlay';
import idleController from '@helpers/idleController';
import overlayCounter from '@helpers/overlayCounter';
import ReadMetricsTracker from '@helpers/readMetricsTracker';
import {doubleRaf, fastRaf} from '@helpers/schedulers';
import pause from '@helpers/schedulers/pause';
import windowSize from '@helpers/windowSize';
import {getHeavyAnimationPromise} from '@hooks/useHeavyAnimationCheck';
import {i18n} from '@lib/langPack';
import {setAppSettings} from '@stores/appSettings';
import {getBubbleFullMid, splitFullMid} from '@components/chat/bubbles/shared';
import backend from '@backend';

const READ_METRICS_BATCH_THROTTLE = 200;

export const BubblesObserversMixin = {
  initBubbleObservers() {
        this.unreadedObserverCallback = (entry) => {
            if(entry.isIntersecting) {
                const target = entry.target;
                const mid = this.unreaded.get(target);
                this.onUnreadedInViewport('history', target, mid);
            }
        };
        this.unreadedContentObserverCallback = (entry) => {
            // * bubbles only passed by an animated scroll (jump to a mention or reaction) are not seen;
            // * whatever is still visible when the scroll settles is reobserved then
            if(entry.isIntersecting && !this.isHeavyAnimationInProgress) {
                const target = entry.target;
                const mid = this.unreadedContent.get(target);
                this.onUnreadedInViewport('content', target, mid);
            }
        };
        this.viewsObserverCallback = (entry) => {
            if(entry.isIntersecting) {
                const fullMid = getBubbleFullMid(entry.target);
                this.observer.unobserve(entry.target, this.viewsObserverCallback);
                if(this.chat.isPreview)
                    return;
                if(fullMid) {
                    if(this.sponsoredMessagesMids.includes(fullMid)) {
                        const {mid} = splitFullMid(fullMid);
                        const msg = this.sponsoredMessages.find((msg) => msg.mid === mid);
                        const sponsoredMessage = msg === null || msg === void 0 ? void 0 : msg.sponsoredMessage;
                        if(sponsoredMessage && !sponsoredMessage.viewed) {
                            backend.messages.viewSponsored(backend.model.message.sponsoredDetails(sponsoredMessage).id);
                        }
                        return;
                    }
                    this.viewsMids.add(fullMid);
                    this.sendViewCountersDebounced();
                }
            }
        };
        // * guarded to at most once per chat-open (like iOS's hasDisplayedGuestChatMessageTooltip); reset in cleanup
        this.guestChatHintShown = false;
        // * hint explaining guest bots: shown above the "<Bot> for <Visitor>" name of the first guest-chat
        // * message that scrolls into view (iOS shows it in any chat type, at most twice — see
        // * TelegramUI/…/ChatControllerDisplayGuestChatMessageTooltip)
        this.guestChatHintObserverCallback = (entry) => {
            var _a, _b;
            if(!entry.isIntersecting) {
                return;
            }
            const bubble = entry.target;
            if(this.chat.isPreview || this.guestChatHintShown) { // once per chat-open (iOS hasDisplayedGuestChatMessageTooltip)
                this.observer.unobserve(bubble, this.guestChatHintObserverCallback);
                return;
            }
            const shownTimes = this.chat.appSettings.seenTooltips.guestBotPrivacy || 0; // undefined for pre-existing state
            if(shownTimes >= 2) { // twice total (iOS counter notice)
                this.observer.unobserve(bubble, this.guestChatHintObserverCallback);
                return;
            }
            // * notch over the bot's name (element = the .peer-title, which hugs its text). fall back to the
            // * bubble as the anchor when the name is hidden (a grouped, non-first guest bubble)
            const nameNode = bubble.querySelector('.name .peer-title');
            const anchor = (nameNode === null || nameNode === void 0 ? void 0 : nameNode.offsetParent) ? nameNode : bubble;
            // * the observer's root is the whole scroll container, so this fires as soon as ANY pixel of the
            // * bubble intersects — which can be while the name is still under the floating topbar or below the
            // * fold, dropping the (upward) tooltip off-screen. Wait until the name has cleared the topbar with
            // * room above it and sits inside the viewport; keep the bubble observed so a later scroll that
            // * brings it fully into view re-triggers this (the counter isn't spent until we actually show).
            const scrollRect = this.scrollable.container.getBoundingClientRect();
            const topbarBottom = (_b = (_a = this.chat.topbar) === null || _a === void 0 ? void 0 : _a.container.getBoundingClientRect().bottom) !== null && _b !== void 0 ? _b : scrollRect.top;
            const visibleTop = Math.max(scrollRect.top, topbarBottom);
            const anchorRect = anchor.getBoundingClientRect();
            const roomForTooltip = 48; // tooltip height + notch + gap — don't show it half-clipped by the topbar
            if(anchorRect.top - roomForTooltip < visibleTop || anchorRect.top > scrollRect.bottom) {
                return;
            }
            this.observer.unobserve(bubble, this.guestChatHintObserverCallback);
            this.guestChatHintShown = true;
            setAppSettings('seenTooltips', 'guestBotPrivacy', shownTimes + 1);
            // * mount inside the bubble and position absolutely, so the hint scrolls with the message and is
            // * clipped by the chat viewport instead of floating over the topbar (container = bubble clamps the
            // * body's width/position)
            showTooltip({
                element: anchor,
                container: bubble,
                mountOn: bubble,
                absolute: true,
                vertical: 'top',
                textElement: i18n('BotCantReadChatTooltip'),
                paddingX: 8,
                auto: true, // auto-dismiss after a few seconds — it appears unsolicited
                useOverlay: false // don't swallow the user's next click
            });
        };
        this.registerReadMetricsActivity = () => {
            var _a;
            const now = Date.now();
            if(now - this.lastReadMetricsActivity < 1000) { // throttle: the activity window is 15s, so 1s granularity is plenty
                return;
            }
            this.lastReadMetricsActivity = now;
            (_a = this.readMetricsTracker) === null || _a === void 0 ? void 0 : _a.registerActivity();
        };
        this.readMetricsObserverCallback = (entry) => {
            const bubble = entry.target;
            if(entry.isIntersecting) {
                if(!this.readMetricsBubbles.has(bubble)) {
                    const fullMid = getBubbleFullMid(bubble);
                    if(!fullMid) {
                        return;
                    }
                    this.readMetricsBubbles.set(bubble, splitFullMid(fullMid).mid);
                }
            }
            else {
                this.readMetricsBubbles.delete(bubble);
            }
            this.scheduleReadMetricsBatch();
        };
        this._stickerEffectObserverCallback = (entry, callback, selector) => {
            if(entry.isIntersecting) {
                this.observer.unobserve(entry.target, callback);
                const attachmentDiv = entry.target.querySelector(selector);
                getHeavyAnimationPromise().then(() => {
                    if(isInDOM(attachmentDiv)) {
                        simulateClickEvent(attachmentDiv);
                    }
                });
            }
        };
        this.stickerEffectObserverCallback = (entry) => {
            this._stickerEffectObserverCallback(entry, this.stickerEffectObserverCallback, '.attachment');
        };
        this.messageEffectObserverCallback = (entry) => {
            this._stickerEffectObserverCallback(entry, this.messageEffectObserverCallback, '.time-inner .time-effect');
        };
        this.onVideoLoad = async() => {
            if(!USE_VIDEO_OBSERVER) {
                return;
            }
            await getHeavyAnimationPromise();
            await doubleRaf();
            if(this.lastPlayingVideo) {
                return;
            }
            this.checkIntersectingVideos();
        };
        this.modifyBubble = async(callback) => {
            var _a;
            const setBatch = !this.batchingModifying;
            ((_a = this.batchingModifying) !== null && _a !== void 0 ? _a : (this.batchingModifying = [])).push(callback);
            if(setBatch) {
                pause(0).then(async() => {
                    await getHeavyAnimationPromise();
                    const callbacks = this.batchingModifying;
                    const scrollSaver = this.createScrollSaver(false);
                    scrollSaver.save();
                    callbacks.forEach((callback) => callback());
                    scrollSaver.restore();
                    this.batchingModifying = undefined;
                });
            }
        };
  },
  setupReadMetrics() {
      this.readMetricsTracker = new ReadMetricsTracker(({peerId, metric}) => {
          backend.messages.reportReadMetrics(peerId, metric);
      });
      const updateScreenActive = () => {
          // Paused while another chat is pushed on top of this one, or a dark overlay (media viewer) covers it.
          this.readMetricsTracker.setScreenActive(this.chat.appImManager.chat === this.chat && !overlayCounter.isOverlayActive);
      };
      updateScreenActive();
      const updateAppActive = () => {
          // Foreground = tab visible and window focused.
          this.readMetricsTracker.setAppActive(!getAppWindow().document.hidden && getAppWindow().document.hasFocus());
      };
      updateAppActive();
      this.listenerSetter.add(document)('visibilitychange', updateAppActive);
      this.listenerSetter.add(window)('blur', updateAppActive);
      this.listenerSetter.add(window)('focus', updateAppActive);
      this.listenerSetter.add(this.chat.appImManager)('chat_changing', updateScreenActive);
      this.listenerSetter.add(overlayCounter)('change', updateScreenActive);
      const activityEvents = ['pointermove', 'pointerdown', 'touchstart', 'touchmove', 'wheel', 'keydown'];
      activityEvents.forEach((event) => {
          this.listenerSetter.add(this.chat.container)(event, this.registerReadMetricsActivity, {passive: true});
      });
  },
  scheduleReadMetricsBatch() {
      if(this.updateReadMetricsBatchScheduled || !this.readMetricsTracker || !this.readMetricsBubbles.size) {
          return;
      }
      this.updateReadMetricsBatchScheduled = true;
      const now = performance.now();
      const elapsed = this.lastReadMetricsBatchTime ? now - this.lastReadMetricsBatchTime : READ_METRICS_BATCH_THROTTLE;
      const run = () => {
          this.updateReadMetricsBatchScheduled = false;
          this.lastReadMetricsBatchTime = performance.now();
          this.updateReadMetricsBatch();
      };
      if(elapsed >= READ_METRICS_BATCH_THROTTLE) {
          fastRaf(run);
      }
      else {
          window.setTimeout(run, READ_METRICS_BATCH_THROTTLE - elapsed);
      }
  },
  updateReadMetricsBatch() {
      const tracker = this.readMetricsTracker;
      if(!tracker || !this.scrollable || !this.readMetricsBubbles.size) {
          return;
      }
      const rect = this.scrollable.container.getBoundingClientRect();
      tracker.startBatch(this.peerId, rect.top, rect.bottom);
      this.readMetricsBubbles.forEach((mid, bubble) => {
          if(!bubble.isConnected) {
              return;
          }
          const bubbleRect = bubble.getBoundingClientRect();
          if(bubbleRect.bottom <= rect.top || bubbleRect.top >= rect.bottom) { // no overlap (observer lagged a fast scroll)
              return;
          }
          tracker.push(mid, bubbleRect.top, bubbleRect.height);
      });
      tracker.endBatch();
  },
  observeChatInnerResize() {
      if(!('ResizeObserver' in window) || !this.chatInner) {
          return;
      }
      if(this.chatInnerResizeObserver && this.observedChatInner === this.chatInner) {
          return;
      }
      if(this.chatInnerResizeObserver) {
          this.chatInnerResizeObserver.disconnect();
          this.chatInnerResizeObserver = undefined;
      }
      const chatInner = this.chatInner;
      this.observedChatInner = chatInner;
      const initialHeight = chatInner.getBoundingClientRect?.()?.height || chatInner.offsetHeight || 0;
      let prevHeight = initialHeight > 0 ? initialHeight : null;
      const observer = this.chatInnerResizeObserver = new ResizeObserver((entries) => {
          if(this.chatInner !== chatInner) {
              return;
          }
          const entry = entries[entries.length - 1];
          if(!entry) {
              return;
          }
          const nextHeight = entry.contentRect?.height ?? chatInner.offsetHeight ?? 0;
          if(nextHeight <= 0) {
              return;
          }
          if(prevHeight === null) {
              prevHeight = nextHeight;
              return;
          }
          const grew = nextHeight > prevHeight + 0.5;
          prevHeight = nextHeight;
          if(!grew) {
              return;
          }
          if(this.scrolledDown && !this.scrollingToBubble) {
              this.pinToBottomIfAtEnd();
          }
      });
      observer.observe(chatInner);
  },
  createResizeObserver() {
      if(!('ResizeObserver' in window)) {
          return;
      }
      this.observeChatInnerResize();
      if(this.resizeObserver) {
          return;
      }
      const container = this.scrollable.container;
      let wasHeight = 0 /* container.offsetHeight */;
      let resizing = false;
      let skip = false;
      let scrolled = 0;
      let part = 0;
      let rAF = 0;
      // let skipNext = true;
      const onResizeEnd = () => {
          const height = container.offsetHeight;
          const isScrolledDown = this.scrollable.isScrolledToEnd;
          if(height !== wasHeight && (!skip || !isScrolledDown)) { // * fix opening keyboard while ESG is active, offsetHeight will change right between 'start' and this first frame
              part += wasHeight - height;
          }
          /* if(DEBUG) {
            this.log('resize end', scrolled, part, this.scrollable.scrollTop, height, wasHeight, this.scrollable.isScrolledDown);
          } */
          if(part) {
              this.scrollable.setScrollPositionSilently(this.scrollable.scrollPosition + Math.round(part));
          }
          wasHeight = height;
          scrolled = 0;
          rAF = 0;
          part = 0;
          resizing = false;
          skip = false;
          this.scheduleReadMetricsBatch(); // viewport height changed -> recompute height ratios / visibility
      };
      const setEndRAF = (single) => {
          if(rAF)
              window.cancelAnimationFrame(rAF);
          rAF = window.requestAnimationFrame(single ? onResizeEnd : () => {
              rAF = window.requestAnimationFrame(onResizeEnd);
              // this.log('resize after RAF', part);
          });
      };
      const processEntries = (entries) => {
          /* if(skipNext) {
            skipNext = false;
            return;
          } */
          if(skip) {
              setEndRAF(false);
              return;
          }
          const entry = entries[0];
          const height = entry.contentRect.height; /* Math.ceil(entry.contentRect.height); */
          if(!wasHeight) {
              wasHeight = height;
              return;
          }
          const realDiff = wasHeight - height;
          let diff = realDiff + part;
          const _part = diff % 1;
          diff -= _part;
          if(!resizing) {
              resizing = true;
              /* if(DEBUG) {
                this.log('resize start', realDiff, this.scrollable.scrollTop, this.scrollable.container.offsetHeight, this.scrollable.isScrolledDown);
              } */
              if(realDiff < 0 && this.scrollable.isScrolledToEnd) {
                  // if(isSafari) { // * fix opening keyboard while ESG is active
                  part = -realDiff;
                  // }
                  skip = true;
                  setEndRAF(false);
                  return;
              }
          }
          scrolled += diff;
          /* if(DEBUG) {
            this.log('resize', wasHeight - height, diff, this.scrollable.container.offsetHeight, this.scrollable.isScrolledDown, height, wasHeight);
          } */
          if(diff) {
              const needScrollTop = this.scrollable.scrollPosition + diff;
              this.scrollable.setScrollPositionSilently(needScrollTop);
          }
          setEndRAF(false);
          part = _part;
          wasHeight = height;
      };
      const resizeObserver = this.resizeObserver = new ResizeObserver(processEntries);
      resizeObserver.observe(container);
  },
  destroyResizeObserver() {
      const resizeObserver = this.resizeObserver;
      if(resizeObserver) {
          resizeObserver.disconnect();
          this.resizeObserver = undefined;
      }
      const chatInnerResizeObserver = this.chatInnerResizeObserver;
      if(chatInnerResizeObserver) {
          chatInnerResizeObserver.disconnect();
          this.chatInnerResizeObserver = undefined;
      }
      this.observedChatInner = undefined;
  },
  onUnreadedInViewport(type, target, mid) {
      let {unreadedSeen, unreadedObserverCallback, unreaded} = this;
      if(type === 'content') {
          unreadedSeen = this.unreadedContentSeen;
          unreadedObserverCallback = this.unreadedContentObserverCallback;
          unreaded = this.unreadedContent;
      }
      unreadedSeen.add(mid);
      this.observer.unobserve(target, unreadedObserverCallback);
      unreaded.delete(target);
      this.readUnreaded(type);
  },
  isUnreadedChatChanged() {
      const {unreadedChat, chat} = this;
      return unreadedChat && (unreadedChat.peerId !== chat.peerId ||
          unreadedChat.threadId !== chat.threadId ||
          unreadedChat.monoforumThreadId !== chat.monoforumThreadId);
  },
  readUnreaded(type) {
      if(this.chat.isPreview || this.chat.isAggregatedMonoforum())
          return;
      const readPromiseKey = type === 'history' ? 'readPromise' : 'readContentPromise';
      if(this[readPromiseKey])
          return;
      const unreadedSeenKey = type === 'history' ? 'unreadedSeen' : 'unreadedContentSeen';
      const middleware = this.getMiddleware();
      this[readPromiseKey] = idleController.getFocusPromise().then(async() => {
          // like a failed middleware, a stale unreadedChat leaves `this[readPromiseKey]` latched —
          // `cleanup()` is what resets both the promise and the sets
          if(!middleware() || this.isUnreadedChatChanged())
              return;
          const {peerId, threadId, monoforumThreadId} = this.chat;
          let callback;
          if(type === 'history') {
              let maxId = Math.max(...Array.from(this[unreadedSeenKey]));
              // ? if message with maxId is not rendered ?
              if(this.scrollable.loadedAll.bottom) {
                  const rendered = this.getRenderedHistory('desc', true);
                  const bubblesMaxId = rendered ? splitFullMid(rendered[0]).mid : -1;
                  if(maxId >= bubblesMaxId) {
                      maxId = Math.max(this.chat.getHistoryMaxId() || 0, maxId);
                      if(!middleware())
                          return;
                  }
              }
              this.unreaded.forEach((mid, target) => {
                  if(mid <= maxId) {
                      this.onUnreadedInViewport('history', target, mid);
                  }
              });
              if(DEBUG) {
                  this.log('will readHistory by maxId:', maxId);
              }
              callback = () => backend.messages.markRead({peerId, maxMessageId: maxId, threadId, monoforumThreadId});
          }
          else {
              const readContents = [];
              for(const mid of this.unreadedContentSeen) {
                  const message = this.chat.getMessage(mid);
                  if(backend.model.message.isMentionUnread(message) || backend.model.message.unreadReactions(message)) {
                      readContents.push(mid);
                  }
              }
              if(DEBUG) {
                  this.log('will readMessages', readContents);
              }
              callback = () => backend.messages.markRead({peerId, messageIds: readContents});
          }
          this[unreadedSeenKey].clear();
          // const promise = Promise.resolve();
          const promise = callback();
          return promise.catch((err) => {
              this.log.error('read err:', type, err);
              callback();
          }).finally(() => {
              if(!middleware())
                  return;
              this[readPromiseKey] = undefined;
              if(this[unreadedSeenKey].size) {
                  this.readUnreaded(type);
              }
          });
      });
  },
  scheduleCheckIntersectingVideos() {
      if(!USE_VIDEO_OBSERVER || this.checkIntersectingVideosScheduled) {
          return;
      }
      this.checkIntersectingVideosScheduled = true;
      fastRaf(() => {
          this.checkIntersectingVideosScheduled = false;
          this.checkIntersectingVideos();
      });
  },
  checkIntersectingVideos() {
      var _a;
      if(!USE_VIDEO_OBSERVER) {
          return;
      }
      const intersecting = (_a = this.observer) === null || _a === void 0 ? void 0 : _a.getIntersecting();
      if(!intersecting) {
          return;
      }
      const videos = Array.from(intersecting).filter((el) => el instanceof HTMLVideoElement && el.mini);
      const centerY = videos.length ? windowSize.height / 2 : 0;
      const distances = videos.map((video) => {
          const bubble = findUpClassName(video, 'bubble');
          const rect = video.getBoundingClientRect();
          const rectBubble = bubble.getBoundingClientRect();
          const distanceToVerticalCenter = Math.abs(rect.top + rect.height / 2 - centerY);
          let distanceBubbleToVerticalCenter = rectBubble.top > centerY ? rectBubble.top - centerY : centerY - rectBubble.bottom;
          if(rectBubble.top < centerY && rectBubble.bottom > centerY) { // * if bubble is in the center
              distanceBubbleToVerticalCenter = 0;
          }
          return {
              video,
              rect,
              /* , bubble */
              distance: distanceToVerticalCenter,
              distanceBubble: distanceBubbleToVerticalCenter
          };
      }).sort((a, b) => a.distance - b.distance);
      let closest = distances[0];
      if(this.scrolledDown && closest) { // * if it's the last message
          distances.sort((a, b) => b.rect.bottom - a.rect.bottom);
          closest = distances[0];
      }
      else if(closest && closest.distance > 150 && closest.distanceBubble > 150) {
          closest = undefined;
      }
      const video = closest === null || closest === void 0 ? void 0 : closest.video;
      if(this.lastPlayingVideo !== video) {
          const animationItem = animationIntersector.getAnimations(this.lastPlayingVideo)[0];
          if(animationItem) {
              animationIntersector.toggleItemLock(animationItem, true);
              this.lastPlayingVideo.pause();
          }
          this.lastPlayingVideo = video;
          if(video) {
              // console.log('video', video);
              const animationItem = animationIntersector.getAnimations(video)[0];
              animationIntersector.toggleItemLock(animationItem, false);
              safePlay(video);
          }
      }
  },
  setUnreadObserver(type, bubble, mid, element = bubble) {
      if(this.chat.isPreview || this.chat.isAggregatedMonoforum())
          return;
      mid !== null && mid !== void 0 ? mid : (mid = bubble.maxBubbleMid);
      // registration always happens while rendering the current chat, so this snapshot is the
      // authoritative owner of every mid in the unreaded maps/sets
      const {peerId, threadId, monoforumThreadId} = this.chat;
      this.unreadedChat = {peerId, threadId, monoforumThreadId};
      // this.log('not our message', message, message.pFlags.unread);
      this.observer.observe(element, type === 'history' ? this.unreadedObserverCallback : this.unreadedContentObserverCallback);
      (type === 'history' ? this.unreaded : this.unreadedContent).set(element, mid);
  },
  reobserveAllUnreadContent() {
      if(!this.observer)
          return;
      for(const element of this.unreadedContent.keys()) {
          this.observer.reobserve(element);
      }
  },
  reobserveUnreadContent(peerId, mid) {
      if(!this.observer)
          return;
      const bubble = this.getBubble(peerId, mid);
      if(!bubble || !this.unreadedContent.has(bubble))
          return;
      this.observer.reobserve(bubble);
  }
};
