import {mainAlbumMessage} from '@helpers/messageAlbum';
import {ChatType} from '@components/chat/chatType';
import Icon from '@components/icon';
import SetTransition from '@components/singleTransition';
import DEBUG from '@config/debug';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import {IS_MOBILE} from '@environment/userAgent';
import {cancelContextMenuOpening} from '@helpers/dom/attachContextMenuListener';
import cancelEvent from '@helpers/dom/cancelEvent';
import findUpClassName from '@helpers/dom/findUpClassName';
import getSelectedText from '@helpers/dom/getSelectedText';
import getVisibleRect from '@helpers/dom/getVisibleRect';
import handleHorizontalSwipe from '@helpers/dom/handleHorizontalSwipe';
import placeCaretAtEnd from '@helpers/dom/placeCaretAtEnd';
import ListenerSetter from '@helpers/listenerSetter';
import {fastRaf} from '@helpers/schedulers';
import debounce from '@helpers/schedulers/debounce';
import {TEST_BUBBLES_DELETION, getBubbleFullMid} from '@components/chat/bubbles/shared';
import backend from '@backend';

export const BubblesReplySwipeMixin = {
  attachContainerListeners() {
      const container = this.container;
      if(this.chat.isPreview) {
          // Belt-and-suspenders: every other isPreview short-circuit in this file gates a
          // specific delegate (`onBubblesClick`, `readMessages`, …). Sponsored / menu / close
          // buttons inside bubbles bind their own listeners directly on their DOM and skip
          // those delegates — a capture-phase swallow on the bubbles container kills them all
          // before anything can run, complementing the `.bubble { pointer-events: none }`
          // CSS that handles regular bubble children. Context menu / selection / dblclick
          // listeners are skipped entirely (preview is read-only).
          this.listenerSetter.add(container)('click', (e) => {
              e.stopImmediatePropagation();
              e.preventDefault();
          }, {capture: true});
          return;
      }
      this.chat.contextMenu.attachTo(container);
      this.chat.selection.attachListeners(container, new ListenerSetter());
      if(DEBUG) {
          this.listenerSetter.add(container)('dblclick', (e) => {
              const bubble = findUpClassName(e.target, 'grouped-item') || findUpClassName(e.target, 'bubble');
              if(bubble) {
                  const fullMid = getBubbleFullMid(bubble);
                  if(TEST_BUBBLES_DELETION) {
                      return this.deleteMessagesByIds([fullMid], true);
                  }
                  this.log('debug message:', this.chat.getMessage(fullMid));
                  this.highlightBubble(bubble);
              }
          });
      }
      if(!IS_MOBILE && !TEST_BUBBLES_DELETION) {
          this.listenerSetter.add(container)('dblclick', async(e) => {
              if(this.chat.type === ChatType.Pinned ||
                  this.chat.type === ChatType.Logs ||
                  this.chat.selection.isSelecting ||
                  !this.chat.input.canSendPlain()) {
                  return;
              }
              if(findUpClassName(e.target, 'attachment') ||
                  findUpClassName(e.target, 'audio') ||
                  findUpClassName(e.target, 'document') ||
                  findUpClassName(e.target, 'contact') ||
                  findUpClassName(e.target, 'time') ||
                  findUpClassName(e.target, 'code-header-button') ||
                  findUpClassName(e.target, 'reaction') ||
                  findUpClassName(e.target, 'bubble-beside-button') ||
                  findUpClassName(e.target, 'bubble-hover-reply') ||
                  findUpClassName(e.target, 'poll-message-content')) {
                  return;
              }
              const target = e.target;
              let bubble = target.classList.contains('bubble') ?
                  target :
                  (target.classList.contains('document-selection') ? target.parentElement : null);
              const selectedText = getSelectedText();
              if(!bubble && (!selectedText.trim() || /^\s/.test(selectedText))) {
                  bubble = findUpClassName(target, 'bubble');
                  // cancelEvent(e);
                  // cancelSelection();
              }
              if(bubble && !bubble.classList.contains('bubble-first')) {
                  if(!this.canReplyToBubble(bubble, {requireSendPlain: true})) {
                      return;
                  }
                  const message = this.chat.getMessage(getBubbleFullMid(bubble));
                  void this.initReplyToMessage(message);
              }
          });
      }
      else if(IS_TOUCH_SUPPORTED) {
          const controller = this.createReplySwipeController(container);
          this.replySwipeHandler = handleHorizontalSwipe({
              element: container,
              verifyTouchTarget: async(e) => {
                  if(this.chat.type === ChatType.Pinned ||
                      this.chat.selection.isSelecting ||
                      !(await this.chat.canSend())) {
                      return false;
                  }
                  const bubble = findUpClassName(e.target, 'bubble');
                  if(!bubble ||
                      bubble.classList.contains('service') ||
                      bubble.classList.contains('is-sending') ||
                      !this.canReplyToBubble(bubble)) {
                      return false;
                  }
                  controller.prepare(bubble);
                  return true;
              },
              onSwipe: (xDiff) => {
                  controller.move(xDiff);
              },
              onReset: () => {
                  controller.reset();
              },
              listenerOptions: {capture: true}
          });
      }
      // * Swipe-to-reply on laptop trackpads: a two-finger horizontal swipe is delivered as
      // * `wheel` events (deltaX), not touch. Reuse the same reply visuals as the touch path,
      // * driven from a wheel gesture with per-gesture axis locking so vertical scrolling and
      // * horizontally-scrollable children (code blocks, wide tables) keep working.
      if(!IS_MOBILE) {
          this.attachReplyWheelSwipe(container);
      }
  },
  createReplySwipeController(container) {
      const className = 'is-gesturing-reply';
      const MAX = 64;
      const replyAfter = MAX * .75;
      let shouldReply = false;
      let started = false; // visual setup applied — deferred to the first move so a tap leaves no litter
      let target;
      let icon;
      let swipeAvatar;
      // Validate + resolve the target and its group avatar. NO DOM mutation here: the touch path calls
      // this on touchstart (verifyTouchTarget), and a tap that never moves must not leave the
      // `is-gesturing-reply` class or the reply icon behind — those are applied lazily by `begin` on the
      // first `move`.
      const prepare = (bubble) => {
          target = bubble;
          swipeAvatar = undefined;
          started = false;
          try {
              const avatar = target.parentElement.querySelector('.bubbles-group-avatar');
              if(avatar) {
                  const visibleRect = getVisibleRect(avatar, target);
                  if(visibleRect) {
                      swipeAvatar = avatar;
                  }
              }
          }
          catch(err) { }
      };
      const begin = () => {
          [target, swipeAvatar].filter(Boolean).forEach((element) => {
              SetTransition({
                  element,
                  className,
                  forwards: true,
                  duration: 250
              });
              void element.offsetLeft; // reflow
          });
          if(!icon) {
              icon = Icon('reply_filled', 'bubble-gesture-reply-icon');
          }
          else {
              icon.classList.remove('is-visible', 'is-hiding'); // reuse after a possibly-interrupted fade-out
              icon.style.opacity = '';
          }
          target /* .querySelector('.bubble-content') */.append(icon);
      };
      const move = (xDiff) => {
          if(!started) {
              started = true;
              begin();
          }
          shouldReply = xDiff >= replyAfter;
          if(shouldReply && !icon.classList.contains('is-visible')) {
              icon.classList.add('is-visible');
          }
          icon.style.opacity = '' + Math.min(1, xDiff / replyAfter);
          const x = -Math.max(0, Math.min(MAX, xDiff));
          const transform = `translateX(${x}px)`;
          target.style.transform = transform;
          if(swipeAvatar) {
              swipeAvatar.style.transform = transform;
          }
          cancelContextMenuOpening();
      };
      const reset = () => {
          if(!started) { // gesture ended with no movement — nothing was shown, just drop the target
              target = swipeAvatar = undefined;
              return;
          }
          started = false;
          const _target = target;
          const _swipeAvatar = swipeAvatar;
          target = swipeAvatar = undefined;
          // fade the icon out over the slide-back rather than dropping it in one frame
          icon.classList.add('is-hiding');
          const onTransitionEnd = () => {
              if(icon.parentElement === _target) {
                  icon.classList.remove('is-visible', 'is-hiding');
                  icon.style.opacity = '';
                  icon.remove();
              }
          };
          [_target, _swipeAvatar].filter(Boolean).forEach((element, idx) => {
              SetTransition({
                  element,
                  className,
                  forwards: false,
                  duration: 250,
                  onTransitionEnd: idx === 0 ? onTransitionEnd : undefined
              });
          });
          const triggerReply = shouldReply;
          shouldReply = false;
          if(triggerReply) {
              const message = this.chat.getMessage(getBubbleFullMid(_target));
              if(message && !(backend.model.message.isEphemeral(message) && backend.model.message.isOut(message))) {
                  // Focus composer input synchronously inside the touchend user gesture so
                  // Android WebView / mobile browsers open the soft keyboard reliably.
                  // (`placeCaretAtEnd` guards against unfocused touch inputs, so focus directly first.)
                  const messageInput = this.chat.input?.messageInput;
                  if(messageInput && this.chat.input?.canSendPlain?.() !== false) {
                      messageInput.focus();
                      placeCaretAtEnd(messageInput, true, false);
                  }
                  void this.initReplyToMessage(message);
              }
          }
          fastRaf(() => {
              _target.style.transform = '';
              if(_swipeAvatar) {
                  _swipeAvatar.style.transform = '';
              }
          });
      };
      return {MAX, prepare, move, reset};
  },
  attachReplyWheelSwipe(container) {
      const controller = this.createReplySwipeController(container);
      const {MAX} = controller;
      const SCALE = 0.25;
      const IDLE_DELAY = 75; // ms of wheel silence = gesture end (also the no-momentum commit delay)
      // Inertia detection: a trackpad keeps firing `wheel` events for ~1s after the fingers lift, the
      // magnitude decaying smoothly. The browser gives no "fingers up" signal, so we approximate release by
      // spotting a SUSTAINED coast and finish the gesture there. It must be strict: the brief slow-down at
      // the END of an active push (fingers still down) also decays, so a short streak would fire too early
      // (fired-before-release). Hence a long streak of decaying events (longer than any plausible finger
      // ease-out), robust to the tiny up-jitter within a real coast, and gated on a genuine flick's peak.
      const INERTIA_DECEL_EVENTS = 8; // consecutive decaying events to call it a coast (not an ease-out)
      const INERTIA_PEAK_RATIO = 0.7; // ...with magnitude fallen to this fraction of the gesture's peak
      const INERTIA_MIN_PEAK = 12; // ...and only after a real flick (slow drags carry no momentum)
      const INERTIA_REACCEL_RATIO = 1.2; // a jump past this fraction of the last delta = the finger pushed again
      let axis; // undefined while the gesture axis is still undecided
      let offset = 0;
      let gesturing = false;
      let released = false; // fingers lifted (inertia/idle) — swallow the momentum tail
      let prevAbs = -1, peakAbs = 0, decel = 0; // delta-magnitude trend for inertia detection
      const finish = () => {
          if(gesturing) {
              gesturing = false;
              controller.reset(); // fires the reply iff shouldReply (offset >= replyAfter at release)
          }
      };
      // Trailing-edge only: the true end of the wheel burst — also the fallback `finish` for a slow drag
      // that stops without any momentum tail for the inertia heuristic to catch.
      const idle = debounce(() => {
          finish();
          axis = undefined;
          offset = 0;
          released = false;
          prevAbs = -1;
          peakAbs = decel = 0;
      }, IDLE_DELAY, false);
      // Let an inner element (code block, wide table) consume the swipe if it can still scroll that way.
      // The reply swipe only ever engages with deltaX > 0 (rightward), so we only care whether an inner
      // element can still scroll right (i.e. isn't already at its right edge).
      const childCanScrollX = (from) => {
          let element = from;
          while(element && element !== container) {
              if(element.scrollWidth > element.clientWidth) {
                  const overflowX = window.getComputedStyle(element).overflowX;
                  if((overflowX === 'auto' || overflowX === 'scroll') &&
                      element.scrollLeft < element.scrollWidth - element.clientWidth - 1) {
                      return true;
                  }
              }
              element = element.parentElement;
          }
          return false;
      };
      this.listenerSetter.add(container)('wheel', (e) => {
          // pinch-zoom (ctrl/meta) or a mouse wheel scrolling sideways (holding shift maps the wheel's
          // deltaY onto deltaX) — a modifier is held, so this is not a trackpad reply swipe
          if(e.ctrlKey || e.metaKey || e.shiftKey) {
              return;
          }
          // normalize line/page delta modes (horizontal tilt-wheel mice) to pixels
          const deltaX = e.deltaX * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? container.clientWidth : 1);
          if(axis === undefined) {
              // Only a horizontal-dominant swipe in the reply direction (deltaX > 0, i.e. dragging the
              // bubble left) engages; the opposite direction is left untouched so the browser's
              // back/forward swipe still works over the chat.
              if(deltaX <= 0 ||
                  Math.abs(deltaX) <= Math.abs(e.deltaY) ||
                  this.chat.type === ChatType.Pinned ||
                  this.chat.type === ChatType.Logs ||
                  this.chat.selection.isSelecting ||
                  !this.chat.input.canSendPlain() ||
                  childCanScrollX(e.target)) {
                  axis = 'y'; // vertical / wrong-direction / not repliable — ignore for the rest of the gesture
                  idle();
                  return;
              }
              const bubble = findUpClassName(e.target, 'bubble');
              if(!bubble ||
                  bubble.classList.contains('service') ||
                  bubble.classList.contains('is-sending') ||
                  !this.canReplyToBubble(bubble)) {
                  axis = 'y';
                  idle();
                  return;
              }
              axis = 'x';
              offset = 0;
              prevAbs = -1;
              peakAbs = decel = 0;
              gesturing = true;
              controller.prepare(bubble);
          }
          if(axis === 'y') {
              idle();
              return;
          }
          cancelEvent(e);
          // Fingers already lifted this gesture: swallow the whole decaying inertia tail so its (jittery)
          // events can't nudge the bubble or re-engage a gesture after the reply already fired, until the
          // wheel finally goes idle. (Trying to distinguish a new scroll/swipe from the tail here misreads
          // momentum jitter as fresh input and makes the bubble twitch after release — not worth it.)
          if(released) {
              idle();
              return;
          }
          // Active phase — the fingers are still on the trackpad.
          offset = Math.max(0, Math.min(MAX, offset + deltaX * SCALE));
          controller.move(offset);
          // Track the delta-magnitude trend to spot the transition into inertia (see the constants above).
          // A real coast decays smoothly with only tiny up-jitter; the finger pushing again shows up as a
          // clear jump, which alone resets the streak. Flat/jittery events neither extend nor reset it.
          const abs = Math.abs(deltaX);
          if(abs > peakAbs)
              peakAbs = abs;
          if(prevAbs >= 0) {
              if(abs < prevAbs)
                  ++decel;
              else if(abs > prevAbs * INERTIA_REACCEL_RATIO)
                  decel = 0; // clear re-acceleration → still dragging
          }
          prevAbs = abs;
          if(peakAbs >= INERTIA_MIN_PEAK &&
              decel >= INERTIA_DECEL_EVENTS &&
              abs < peakAbs * INERTIA_PEAK_RATIO) {
              released = true; // inertia has begun → the fingers have left
              finish(); // fires the reply iff we're past the threshold right now
          }
          idle();
      }, {passive: false, capture: true});
  },
  canReplyToBubble(bubble, {requireSendPlain = false} = {}) {
      if(!bubble ||
          bubble.classList.contains('service') ||
          bubble.classList.contains('is-sending') ||
          this.chat.type === ChatType.Pinned ||
          this.chat.type === ChatType.Logs ||
          this.chat.type === ChatType.Scheduled ||
          this.chat.isPreview ||
          this.chat.selection.isSelecting) {
          return false;
      }
      if(requireSendPlain && !this.chat.input?.canSendPlain?.()) {
          return false;
      }
      const message = this.chat.getMessage(getBubbleFullMid(bubble));
      return Boolean(
          message &&
          backend.model.message.isRegular(message) &&
          !backend.model.message.isOutgoing(message) &&
          message.peerId === this.peerId &&
          !backend.model.message.isEphemeral(message)
      );
  },
  async initReplyToMessage(message) {
      if(!message) {
          return;
      }
      const targetMessage = (await mainAlbumMessage(message)) || message;
      if(!targetMessage || targetMessage.peerId !== this.peerId) {
          return;
      }
      this.chat.input.initMessageReply(this.chat.input.getChatInputReplyToFromMessage(targetMessage));
  }
};
