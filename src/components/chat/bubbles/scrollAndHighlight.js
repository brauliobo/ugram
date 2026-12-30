import isEphemeralMessage from '@appManagers/utils/messages/isEphemeralMessage';
import {linkToPollOption} from '@components/chat/bubbleParts/pollMessageContent/pollToOptionLink';
import {ChatType} from '@components/chat/chatType';
import Scrollable from '@components/scrollable';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import {IS_SAFARI} from '@environment/userAgent';
import animateSomethingWithScroll from '@helpers/animateSomethingWithScroll';
import compareUint8Arrays from '@helpers/bytes/compareUint8Arrays';
import findUpClassName from '@helpers/dom/findUpClassName';
import getViewportSlice from '@helpers/dom/getViewportSlice';
import highlightText, {findTextRect} from '@helpers/dom/textHighlight';
import whichChild from '@helpers/dom/whichChild';
import {FocusDirection} from '@helpers/fastSmoothScroll';
import mediaSizes from '@helpers/mediaSizes';
import {fastRaf} from '@helpers/schedulers';
import ScrollSaver from '@helpers/scrollSaver';
import windowSize from '@helpers/windowSize';
import {BUBBLE_HIGHLIGHT_DURATION, BUBBLE_TEXT_HIGHLIGHT_DURATION, BUBBLE_TEXT_HIGHLIGHT_SKIP, DO_NOT_SLICE_VIEWPORT, DO_NOT_SLICE_VIEWPORT_ON_RENDER, EMPTY_FULL_MID, SCROLLED_DOWN_THRESHOLD, STICKY_OFFSET, getBubbleFullMid, shouldShowUnknownUserPlaceholder, splitFullMid} from '@components/chat/bubbles/shared';

export const BubblesScrollAndHighlightMixin = {
  initScrollHandlers() {
        this.saveReflowScroll = () => {
            const scrollable = this.scrollable;
            if(!scrollable)
                return;
            this.reflowWasAtEnd = scrollable.isScrolledToEnd;
            this.reflowAnchor = undefined;
            if(this.reflowWasAtEnd)
                return; // bottom-stick needs no anchor
            const container = scrollable.container;
            const cTop = container.getBoundingClientRect().top;
            const bubbles = container.querySelectorAll('.bubble:not(.is-date):not(.is-sponsored):not(.botforum-new-topic-bubble)');
            const length = bubbles.length;
            let low = 0;
            let high = length;
            let foundRect;
            while(low < high) {
                const mid = (low + high) >> 1;
                const rect = bubbles[mid].getBoundingClientRect();
                if(rect.bottom <= cTop + 1) {
                    low = mid + 1;
                }
                else {
                    foundRect = rect;
                    high = mid;
                }
            }
            if(low < length) {
                const bubble = bubbles[low];
                this.reflowAnchor = {element: bubble, offset: foundRect.top - cTop};
            }
        };
        this.restoreReflowScroll = () => {
            const scrollable = this.scrollable;
            if(!scrollable)
                return;
            if(this.reflowWasAtEnd) {
                this.setScrollToBottomSilently(); // keep the chat pinned to the bottom
                return;
            }
            const anchor = this.reflowAnchor;
            if(!(anchor === null || anchor === void 0 ? void 0 : anchor.element.isConnected))
                return;
            const cTop = scrollable.container.getBoundingClientRect().top;
            const currentOffset = anchor.element.getBoundingClientRect().top - cTop;
            const delta = currentOffset - anchor.offset;
            if(Math.abs(delta) > 0.5) {
                scrollable.setScrollPositionSilently(scrollable.scrollPosition + delta);
            }
        };
        this.onScroll = (ignoreHeavyAnimation, scrollDimensions, forceDown) => {
            // return;
            var _a, _b, _c, _d, _e;
            if(this.isHeavyAnimationInProgress) {
                (_a = this.sliceViewportDebounced) === null || _a === void 0 ? void 0 : _a.clearTimeout();
                // * В таком случае, кнопка не будет моргать если чат в самом низу, и правильно отработает случай написания нового сообщения и проскролла вниз
                if(this.scrolledDown && !ignoreHeavyAnimation) {
                    return;
                }
            }
            else {
                (_b = this.chat.topbar.pinnedMessage) === null || _b === void 0 ? void 0 : _b.setCorrectIndexThrottled(this.scrollable.lastScrollDirection);
                (_c = this.sliceViewportDebounced) === null || _c === void 0 ? void 0 : _c.call(this);
                this.setStickyDateManually();
            }
            // lottieLoader.checkAnimations(false, 'chat');
            if(scrollDimensions && scrollDimensions.distanceToEnd < SCROLLED_DOWN_THRESHOLD && this.scrolledDown) {
                return;
            }
            const distanceToEnd = forceDown ? 0 : (_d = scrollDimensions === null || scrollDimensions === void 0 ? void 0 : scrollDimensions.distanceToEnd) !== null && _d !== void 0 ? _d : this.scrollable.getDistanceToEnd();
            if( /* !IS_TOUCH_SUPPORTED &&  */(this.scrollable.lastScrollDirection !== 0 && distanceToEnd > 0) || scrollDimensions || forceDown) {
                // if(/* !IS_TOUCH_SUPPORTED &&  */(this.scrollable.lastScrollDirection !== 0 || scrollDimensions) && distanceToEnd > 0) {
                if(this.isScrollingTimeout) {
                    clearTimeout(this.isScrollingTimeout);
                }
                else if(!this.chatInner.classList.contains('is-scrolling')) {
                    this.chatInner.classList.add('is-scrolling');
                }
                this.isScrollingTimeout = window.setTimeout(() => {
                    this.chatInner.classList.remove('is-scrolling');
                    this.isScrollingTimeout = 0;
                }, 1350 + ((_e = scrollDimensions === null || scrollDimensions === void 0 ? void 0 : scrollDimensions.duration) !== null && _e !== void 0 ? _e : 0));
            }
            const shouldBeScrolledDown = distanceToEnd < SCROLLED_DOWN_THRESHOLD && (forceDown || this.scrollable.loadedAll.bottom || this.chat.setPeerPromise || !this.peerId);
            if(shouldBeScrolledDown) {
                if(!this.scrolledDown) {
                    this.container.classList.add('scrolled-down');
                    this.scrolledDown = true;
                    this.updateGoDownVisibility();
                }
            }
            else if(this.scrolledDown || this.container.classList.contains('scrolled-down')) {
                this.container.classList.remove('scrolled-down');
                this.scrolledDown = false;
                this.updateGoDownVisibility();
            }
            this.scheduleCheckIntersectingVideos();
            // Recompute visible ranges (also on programmatic scroll); user-activity is fed only by real
            // input events, so the scroll handler intentionally does NOT register activity here.
            this.scheduleReadMetricsBatch();
        };
        this.updateStickyIntersectorRootMargin = () => {
            if(!this.stickyIntersector)
                return;
            const top = this.chat.chatPaddingTop[0]();
            const bottom = this.chat.chatPaddingBottom[0]();
            this.stickyIntersector.setRootMargin(`-${top}px 0px -${bottom}px 0px`);
        };
        this.updateGoDownVisibility = () => {
            const visible = !this.scrolledDown &&
                !this.container.classList.contains('search-results-active');
            this.chat.container.classList.toggle('is-go-down-visible', visible);
        };
  },
  createScrollSaver(reverse = true) {
      const scrollSaver = new ScrollSaver(this.scrollable, '.bubble:not(.is-date):not(.is-sponsored):not(.botforum-new-topic-bubble)', reverse);
      return scrollSaver;
  },
  setStickyDateManually() {
      // const timestamps = Object.keys(this.dateMessages).map((k) => +k).sort((a, b) => b - a);
      // let lastVisible: HTMLElement;
      // // if(this.chatInner.classList.contains('is-scrolling')) {
      // const {scrollTop} = this.scrollable.container;
      // const isOverflown = scrollTop > 0;
      // if(isOverflown) {
      //   for(const timestamp of timestamps) {
      //     const dateMessage = this.dateMessages[timestamp];
      //     const visibleRect = getVisibleRect(dateMessage.container, this.scrollable.container);
      //     if(visibleRect && visibleRect.overflow.top) {
      //       lastVisible = dateMessage.div;
      //     } else if(lastVisible) {
      //       break;
      //     }
      //   }
      // }
      // // }
      // if(lastVisible === this.previousStickyDate) {
      //   return;
      // }
      // if(lastVisible) {
      //   const needReflow = /* !!this.chat.setPeerPromise ||  */!this.previousStickyDate;
      //   if(needReflow) {
      //     lastVisible.classList.add('no-transition');
      //   }
      //   lastVisible.classList.add('is-sticky');
      //   if(needReflow) {
      //     void lastVisible.offsetLeft; // reflow
      //     lastVisible.classList.remove('no-transition');
      //   }
      // }
      // if(this.previousStickyDate && this.previousStickyDate !== lastVisible) {
      //   this.previousStickyDate.classList.remove('is-sticky');
      // }
      // this.previousStickyDate = lastVisible;
  },
  async onGoDownClick() {
      if(!this.followStack.length) {
          // this.onScroll(true, undefined, true);
          this.chat.setMessageId( /* , dialog.top_message */);
          // const dialog = this.appMessagesManager.getDialogByPeerId(this.peerId)[0];
          // if(dialog) {
          //   this.chat.setPeer(this.peerId/* , dialog.top_message */);
          // } else {
          //   this.log('will scroll down 3');
          //   this.scroll.scrollTop = this.scroll.scrollHeight;
          // }
          return;
      }
      const middleware = this.getMiddleware();
      const slice = this.followStack.slice();
      const messages = await Promise.all(slice.map((fullMid) => this.chat.getMessage(fullMid)));
      if(!middleware())
          return;
      slice.forEach((fullMid, idx) => {
          const message = messages[idx];
          const bubble = this.getBubble(fullMid);
          let bad = true;
          if(bubble) {
              const rect = bubble.getBoundingClientRect();
              bad = (windowSize.height / 2) > rect.top;
          }
          else if(message) {
              bad = false;
          }
          if(bad) {
              this.followStack.splice(this.followStack.indexOf(fullMid), 1);
          }
      });
      // ! WARNING
      this.followStack.sort((a, b) => splitFullMid(b).mid - splitFullMid(a).mid);
      const fullMid = this.followStack.pop();
      const {mid} = splitFullMid(fullMid);
      this.chat.setMessageId({lastMsgId: mid});
  },
  setScroll() {
      if(this.scrollable) {
          this.destroyScrollable();
      }
      this.scrollable = new Scrollable(null, 'IM', /* 10300 */ 300, undefined, this.scrollableContainer);
      this.scrollable.container.classList.add('bubbles-scrollable');
      this.setLoaded('top', false, false);
      this.setLoaded('bottom', false, false);
      this.paddingTop = document.createElement('div');
      this.paddingTop.classList.add('bubbles-padding', 'bubbles-padding-top');
      this.paddingTop.style.height = this.chat.chatPaddingTop[0]() + 'px';
      this.paddingBottom = document.createElement('div');
      this.paddingBottom.classList.add('bubbles-padding', 'bubbles-padding-bottom');
      this.paddingBottom.style.height = this.chat.chatPaddingBottom[0]() + 'px';
      this.scrollable.container.append(this.paddingTop, this.chatInner, this.paddingBottom);
      /* const getScrollOffset = () => {
        //return Math.round(Math.max(300, appPhotosManager.windowH / 1.5));
        return 300;
      };

      window.addEventListener('resize', () => {
        this.scrollable.onScrollOffset = getScrollOffset();
      });

      this.scrollable = new Scrollable(this.bubblesContainer, 'y', 'IM', this.chatInner, getScrollOffset()); */
      this.scrollable.onAdditionalScroll = this.onScroll;
      this.scrollable.onScrolledTop = () => this.loadMoreHistory(true);
      this.scrollable.onScrolledBottom = () => this.loadMoreHistory(false);
      // Keep the reflow anchor fresh so a window/PiP-window resize re-pins the user's real scroll
      // position. Dedicated listener (not via onScroll) so it fires reliably on every scroll.
      this.listenerSetter.add(this.scrollable.container)('scroll', this.saveReflowScrollDebounced, {passive: true});
      // this.scrollable.attachSentinels(undefined, 300);
      if(IS_TOUCH_SUPPORTED && false) {
          this.scrollable.container.addEventListener('touchmove', () => {
              if(this.isScrollingTimeout) {
                  clearTimeout(this.isScrollingTimeout);
              }
              else if(!this.chatInner.classList.contains('is-scrolling')) {
                  this.chatInner.classList.add('is-scrolling');
              }
          }, {passive: true});
          this.scrollable.container.addEventListener('touchend', () => {
              if(!this.chatInner.classList.contains('is-scrolling')) {
                  return;
              }
              if(this.isScrollingTimeout) {
                  clearTimeout(this.isScrollingTimeout);
              }
              this.isScrollingTimeout = window.setTimeout(() => {
                  this.chatInner.classList.remove('is-scrolling');
                  this.isScrollingTimeout = 0;
              }, 1350);
          }, {passive: true});
      }
  },
  animateSomethingWithScroll(promise, scrollSaver) {
      if(!scrollSaver) {
          scrollSaver = this.createScrollSaver(true);
          scrollSaver.save();
      }
      animateSomethingWithScroll(promise, this.scrollable, scrollSaver);
  },
  setTopPadding(middleware = this.getMiddleware()) {
      let isPaddingNeeded = false;
      let setPaddingTo;
      if(!this.isTopPaddingSet && this.chat.type !== ChatType.Scheduled) {
          const {clientHeight, scrollHeight} = this.scrollable.container;
          isPaddingNeeded = clientHeight === scrollHeight;
          /* const firstEl = this.chatInner.firstElementChild as HTMLElement;
          if(this.chatInner.firstElementChild) {
            const visibleRect = getVisibleRect(firstEl, this.scrollable.container);
            isPaddingNeeded = !visibleRect.overflow.top && (visibleRect.rect.top - firstEl.offsetTop) !== this.scrollable.container.getBoundingClientRect().top;
          } else {
            isPaddingNeeded = true;
          } */
          if(isPaddingNeeded) {
              /* const add = clientHeight - scrollHeight;
              this.chatInner.style.paddingTop = add + 'px';
              this.scrollable.scrollTop += add; */
              setPaddingTo = this.chatInner;
              setPaddingTo.style.paddingTop = clientHeight + 'px';
              this.scrollable.setScrollPositionSilently(scrollHeight);
              this.isTopPaddingSet = true;
              if(shouldShowUnknownUserPlaceholder(this.peerSettings)) {
                  setPaddingTo.style.minHeight = clientHeight + 'px';
              }
          }
      }
      return {
          isPaddingNeeded,
          unsetPadding: isPaddingNeeded ? () => {
              if(!middleware()) {
                  return;
              }
              setPaddingTo.style.paddingTop = '';
              setPaddingTo.style.minHeight = '';
              this.isTopPaddingSet = false;
          } : undefined
      };
  },
  scrollToBubble(element, position, forceDirection, forceDuration, textHighlight) {
      const bubble = findUpClassName(element, 'bubble');
      if(!element.parentElement) {
          this.log.error('element is not connected', bubble);
      }
      let fallbackToElementStartWhenCentering;
      // * if it's a start, then scroll to start of the group
      if(bubble && position !== 'end') {
          const item = this.bubbleGroups.getItemByBubble(bubble);
          if(item && item.group.firstItem === item && whichChild(item.group.container) === (this.stickyIntersector ? STICKY_OFFSET : 1)) {
              const dateGroup = item.group.container.parentElement;
              // if(whichChild(dateGroup) === 0) {
              fallbackToElementStartWhenCentering = dateGroup;
              // position = 'start';
              // element = dateGroup;
              // }
          }
      }
      // const isLastBubble = this.getLastBubble() === bubble;
      /* if(isLastBubble) {
        element = this.getLastDateGroup();
      } */
      // Scroll positions are computed against bubblesViewport (the visible bubble area)
      // rather than scrollable.container, which extends into the topbar and chat-input
      // zones via inset-block: -page-chats-padding.
      const bubblesViewportRect = this.chat.bubblesViewport.getBoundingClientRect();
      const containerRect = this.scrollable.container.getBoundingClientRect();
      // For 'end', fastSmoothScroll's path uses raw containerRect.bottom and isn't
      // overridable, so compensate via margin to land at viewport.bottom instead.
      // When targeting chatInner itself (scrollToEnd), align with the container's true
      // scrollable bottom so paddingBottom never yields a negative path (scrolling up).
      let margin = 4 + (position === 'end' ? containerRect.bottom - bubblesViewportRect.bottom : 0);
      if(position === 'end' && element === this.chatInner) {
          const elementRect = element.getBoundingClientRect();
          const distanceToEnd = Math.max(0, this.scrollable.getDistanceToEnd());
          margin = distanceToEnd - (elementRect.bottom - containerRect.bottom);
      }
      // * a bubble that does not fit the screen is centered by its start, so the text we are
      // * jumping to can stay far below it — center that text instead then
      const focus = position === 'center' && textHighlight ?
          this.getTextHighlightFocus(element, textHighlight, bubblesViewportRect.height) :
          undefined;
      const isTogglingHelper = this.chat.container.classList.contains('is-toggling-helper');
      const isChangingHeight = isTogglingHelper || (this.chat.input.messageInput &&
          this.chat.input.messageInput.classList.contains('is-changing-height'));
      const isAddingHelper = this.chat.container.classList.contains('is-helper-active');
      const promise = this.scrollable.scrollIntoViewNew({
          element,
          position,
          margin,
          forceDirection,
          forceDuration,
          axis: 'y',
          getElementSize: focus && (() => focus.height),
          getNormalSize: isChangingHeight ? ({rect}) => {
              // return rect.height;
              let height = windowSize.height;
              // height -= this.chat.topbar.container.getBoundingClientRect().height;
              height -= this.container.offsetTop;
              height -= mediaSizes.isMobile || windowSize.height < 570 ? 58 : 78;
              if(isTogglingHelper && isAddingHelper) {
                  height -= mediaSizes.isMobile || windowSize.height < 570 ? 40 : 36;
              }
              return height;
              /* const rowsWrapperHeight = this.chat.input.rowsWrapper.getBoundingClientRect().height;
              const diff = rowsWrapperHeight - 54;
              return rect.height + diff; */
          } : () => bubblesViewportRect.height,
          // * the position is read again when the scroll starts, the offset of the text inside the
          // * bubble survives the bubble moving until then
          getElementPosition: ({elementRect}) => elementRect.top + ((focus === null || focus === void 0 ? void 0 : focus.offset) || 0) - bubblesViewportRect.top,
          // * the fallback would scroll to the date group instead of the text we are centering on
          fallbackToElementStartWhenCentering: focus ? undefined : fallbackToElementStartWhenCentering,
          startCallback: (dimensions) => {
              // this.onScroll(true, this.scrolledDown && dimensions.distanceToEnd <= SCROLLED_DOWN_THRESHOLD ? undefined : dimensions);
              this.onScroll(true, dimensions);
              if(this.updateGradient) {
                  const {gradientRenderer} = this.chat;
                  gradientRenderer === null || gradientRenderer === void 0 ? void 0 : gradientRenderer.toNextPosition(dimensions.getProgress);
                  this.updateGradient = undefined;
              }
          }
      });
      // fix flickering date when opening unread chat and focusing message
      if(forceDirection === FocusDirection.Static) {
          this.scrollable.lastScrollPosition = this.scrollable.scrollPosition;
      }
      return promise;
  },
  isScrolledDownOrNear() {
      const scrollable = this.scrollable;
      if(!scrollable?.loadedAll?.bottom) {
          return false;
      }
      return !!(this.scrolledDown || scrollable.isScrolledToEnd || scrollable.getDistanceToEnd() < SCROLLED_DOWN_THRESHOLD);
  },
  setScrollToBottomSilently() {
      const scrollable = this.scrollable;
      if(!scrollable) {
          return;
      }
      scrollable.setScrollPositionSilently(scrollable.scrollSize);
      scrollable.lastScrollPosition = scrollable.scrollPosition;
      if(scrollable.lastScrollDirection < 0) {
          scrollable.lastScrollDirection = 0;
      }
  },
  pinToBottomSilently() {
      const scrollable = this.scrollable;
      if(!scrollable) {
          return;
      }
      this.setScrollToBottomSilently();
      scrollable.updateThumb?.(scrollable.lastScrollPosition);
      this.onScroll(true, undefined, true);
  },
  pinToBottomIfAtEnd() {
      const scrollable = this.scrollable;
      if(!scrollable?.loadedAll?.bottom || this.isHeavyAnimationInProgress || scrollable.lastScrollDirection < 0) {
          return false;
      }
      if(scrollable.getDistanceToEnd() <= 0) {
          return false;
      }
      this.pinToBottomSilently();
      return true;
  },
  schedulePinToBottomIfAtEnd(middleware = this.getMiddleware()) {
      this.pinToBottomIfAtEnd();
      fastRaf(() => {
          if(!middleware() || this.scrollingToBubble) {
              return;
          }
          this.pinToBottomIfAtEnd();
      });
  },
  async scrollToEnd() {
      const scrollable = this.scrollable;
      if(!scrollable) {
          return;
      }
      if(scrollable.loadedAll.bottom) {
          const distanceToEnd = scrollable.getDistanceToEnd();
          if(distanceToEnd <= 1) {
              if(distanceToEnd > 0) {
                  this.pinToBottomSilently();
              }
              else if(!this.scrolledDown) {
                  this.onScroll(true, undefined, true);
              }
              return;
          }
      }
      const middleware = this.getMiddleware();
      const scrollToken = (this.scrollToEndToken = (this.scrollToEndToken || 0) + 1);
      await this.scrollToBubbleEnd(this.chatInner);
      if(!middleware() || this.scrollToEndToken !== scrollToken) {
          return;
      }
      this.schedulePinToBottomIfAtEnd(() => middleware() && this.scrollToEndToken === scrollToken);
  },
  async scrollToBubbleEnd(bubble) {
      /* if(DEBUG) {
        this.log('scrollToNewLastBubble: will scroll into view:', bubble);
      } */
      if(bubble) {
          this.scrollingToBubble = bubble;
          const middleware = this.getMiddleware();
          await this.scrollToBubble(bubble, 'end', undefined, undefined);
          if(!middleware())
              return;
          if(this.scrollingToBubble === bubble) {
              this.scrollingToBubble = undefined;
          }
      }
  },
  async scrollToBubbleIfLast(bubble) {
      if(this.getLastBubble() === bubble) {
          // return this.scrollToBubbleEnd(bubble);
          return this.scrollToEnd();
      }
  },
  highlightBubble(element, textHighlight) {
      const datasetKey = 'highlightTimeout';
      if(element.dataset[datasetKey]) {
          clearTimeout(+element.dataset[datasetKey]);
          element.classList.remove('is-highlighted');
          void element.offsetWidth; // reflow
      }
      element.classList.add('is-highlighted');
      element.dataset[datasetKey] = '' + setTimeout(() => {
          element.classList.remove('is-highlighted');
          delete element.dataset[datasetKey];
      }, BUBBLE_HIGHLIGHT_DURATION);
      this.highlightBubbleText(element, textHighlight);
  },
  highlightBubbleText(element, match) {
      var _a;
      (_a = this.bubbleTextHighlights.get(element)) === null || _a === void 0 ? void 0 : _a();
      this.bubbleTextHighlights.delete(element);
      if(!match) {
          return;
      }
      const container = this.getBubbleTextContainer(element);
      if(!container) {
          return;
      }
      // * `.message` is positioned and paints below `.bubble-content` background — full line boxes,
      // * appearing iOS-style: the whole text selected, then narrowing down onto the match
      const highlight = highlightText({container, match, skip: BUBBLE_TEXT_HIGHLIGHT_SKIP, lineBoxes: true, animateIn: true});
      if(!highlight.found) {
          highlight.dispose();
          return;
      }
      const timeout = setTimeout(() => {
          this.bubbleTextHighlights.delete(element);
          highlight.fadeOut();
      }, BUBBLE_TEXT_HIGHLIGHT_DURATION);
      this.bubbleTextHighlights.set(element, () => {
          clearTimeout(timeout);
          highlight.dispose();
      });
  },
  getBubbleTextContainer(element) {
      return element.classList.contains('bubble') ? element.querySelector('.message') : element;
  },
  getTextHighlightFocus(element, match, viewportHeight) {
      // * the same size fastSmoothScroll compares against before it gives up on centering
      if(element.scrollHeight < viewportHeight) {
          return;
      }
      const container = this.getBubbleTextContainer(element);
      const rect = container && findTextRect(container, match, BUBBLE_TEXT_HIGHLIGHT_SKIP);
      if(!rect) {
          return;
      }
      const offset = rect.top - element.getBoundingClientRect().top;
      if(offset + rect.height <= viewportHeight) { // * the bubble's start shows it anyway
          return;
      }
      return {offset, height: rect.height};
  },
  prepareToSaveScroll(reverse, sliceTop, sliceBottom) {
      const isMounted = !!this.chatInner.parentElement;
      if(!isMounted) {
          return {};
      }
      const log = this.log.bindPrefix('prepareToSaveScroll');
      log('save');
      const scrollSaver = this.createScrollSaver(reverse);
      scrollSaver.save(); // * let's save scroll position by point before the slicing, not after
      if((sliceTop || sliceBottom) && this.getRenderedLength() && !this.chat.setPeerPromise) {
          const viewportSlice = this.getViewportSlice(true);
          if(!sliceTop)
              viewportSlice.invisibleTop.length = 0;
          if(!sliceBottom)
              viewportSlice.invisibleBottom.length = 0;
          this.deleteViewportSlice(viewportSlice, true);
      }
      // scrollSaver.save(); // ! slicing will corrupt scroll position
      // const saved = scrollSaver.getSaved();
      // const hadScroll = saved.scrollHeight !== saved.clientHeight;
      return {
          restoreScroll: () => {
              log('restore');
              // scrollSaver.restore(_history.length === 1 && !reverse ? false : true);
              scrollSaver.restore(reverse);
              this.onRenderScrollSet(scrollSaver.getSaved());
          },
          scrollSaver
      };
  },
  async animateAsLadder() {
      // Always open chats without staggered zoom-fade message animations so first (cold)
      // and subsequent (cached/warm) chat opens behave identically.
      this.onAnimateLadder = undefined;
      this.resolveLadderAnimation = undefined;
  },
  getViewportSlice(useExtra) {
      // this.log.trace('viewport slice');
      return getViewportSlice({
          overflowElement: this.scrollable.container,
          selector: '.bubbles-date-group .bubble:not(.is-date)',
          extraSize: useExtra ? Math.max(700, windowSize.height) * 2 : undefined,
          extraMinLength: useExtra ? 5 : undefined
      });
  },
  deleteViewportSlice(slice, ignoreScrollSaving) {
      if(DO_NOT_SLICE_VIEWPORT_ON_RENDER) {
          return;
      }
      const {invisibleTop, invisibleBottom} = slice;
      const invisible = invisibleTop.concat(invisibleBottom);
      if(!invisible.length) {
          return;
      }
      const log = this.log.bindPrefix('VIEWPORT-SLICE');
      if(invisibleTop.length) {
          this.setLoaded('top', false);
          this.getHistoryTopPromise = undefined;
          log('will slice top', invisible);
      }
      if(invisibleBottom.length) {
          this.setLoaded('bottom', false);
          this.getHistoryBottomPromise = undefined;
          log('will slice bottom', invisible);
      }
      const fullMids = invisible.map(({element}) => getBubbleFullMid(element));
      if(fullMids.some((fullMid) => {
          const {peerId, mid} = splitFullMid(fullMid);
          return isEphemeralMessage(this.chat.getMessageByPeer(peerId, mid));
      })) {
          this.ephemeralHistoryLoaded = false;
          ++this.ephemeralHistoryGeneration;
      }
      let scrollSaver;
      if( /* !!invisibleTop.length !== !!invisibleBottom.length &&  */!ignoreScrollSaving) {
          scrollSaver = this.createScrollSaver(!!invisibleTop.length);
          scrollSaver.save();
      }
      log('slicing mids', fullMids);
      this.deleteMessagesByIds(fullMids, false, true);
      if(scrollSaver) {
          scrollSaver.restore();
      }
      else if(invisibleTop.length) {
          this.scrollable.lastScrollPosition = this.scrollable.scrollPosition;
      }
  },
  sliceViewport(ignoreHeavyAnimation) {
      // Safari cannot reset the scroll.
      if(IS_SAFARI || (this.isHeavyAnimationInProgress && !ignoreHeavyAnimation) || DO_NOT_SLICE_VIEWPORT) {
          return;
      }
      // const scrollSaver = new ScrollSaver(this.scrollable, true);
      // scrollSaver.save();
      const slice = this.getViewportSlice(true);
      // if(IS_SAFARI) slice.invisibleTop = [];
      this.deleteViewportSlice(slice);
      // scrollSaver.restore();
  },
  highlightBubblePollAnswer(bubble, lastMsgFullMid, pollOption) {
      var _a, _b, _c;
      if(!bubble || lastMsgFullMid === EMPTY_FULL_MID || !pollOption)
          return;
      const message = this.chat.getMessage(lastMsgFullMid);
      if(!message || (message === null || message === void 0 ? void 0 : message._) !== 'message' || ((_a = message === null || message === void 0 ? void 0 : message.media) === null || _a === void 0 ? void 0 : _a._) !== 'messageMediaPoll')
          return;
      let option;
      if(pollOption instanceof Uint8Array) {
          option = pollOption;
      }
      else {
          const maxLength = 100;
          if(pollOption.length > maxLength)
              return; // discard possibly malformed parameter
          option = linkToPollOption(pollOption);
          if(!option)
              return;
      }
      const context = this.contexts.get(bubble);
      if(!context)
          return;
      const pollOptionIndex = message.media.poll.answers.findIndex((answer) => answer._ === 'pollAnswer' && compareUint8Arrays(answer.option, option));
      if(pollOptionIndex === -1)
          return;
      (_c = (_b = context.pollMessageContentControls) === null || _b === void 0 ? void 0 : _b.highlightAnswerWithTimeout) === null || _c === void 0 ? void 0 : _c.call(_b, pollOptionIndex, 3000);
  }
};
