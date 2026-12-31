import {BubblesHistoryLoaderMixin} from '@components/chat/bubbles/historyLoader';
import {BubblesInteractionsMixin} from '@components/chat/bubbles/interactions';
import {BubblesLifecycleMixin} from '@components/chat/bubbles/lifecycle';
import {BubblesMediaAndLookupMixin} from '@components/chat/bubbles/mediaAndLookup';
import {BubblesObserversMixin} from '@components/chat/bubbles/observers';
import {BubblesPeerSetupMixin} from '@components/chat/bubbles/peerSetup';
import {BubblesPlaceholdersAndLocalMixin} from '@components/chat/bubbles/placeholdersAndLocal';
import {BubblesRenderHeaderAndFooterMixin} from '@components/chat/bubbles/renderHeaderAndFooter';
import {BubblesRenderMediaCoreMixin} from '@components/chat/bubbles/renderMediaCore';
import {BubblesRenderMediaExtrasMixin} from '@components/chat/bubbles/renderMediaExtras';
import {BubblesRenderMessageMixin} from '@components/chat/bubbles/renderMessage';
import {BubblesRenderServiceMixin} from '@components/chat/bubbles/renderService';
import {BubblesRenderWebPageMixin} from '@components/chat/bubbles/renderWebPage';
import {BubblesReplySwipeMixin} from '@components/chat/bubbles/replySwipe';
import {BubblesScrollAndHighlightMixin} from '@components/chat/bubbles/scrollAndHighlight';
import {BubblesUpdatesMixin} from '@components/chat/bubbles/updates';
import {readChatChromeSnapshot} from '@components/chat/chatChrome';
import {isVerificationBot} from '@components/chat/utils';
import LazyLoadQueue from '@components/lazyLoadQueue';
import ProgressivePreloader from '@components/preloader';
import {getAppWindow, onAppWindowChange, onBeforeAppWindowChange} from '@helpers/appWindow';
import {formatPhoneNumber} from '@helpers/formatPhoneNumber';
import ListenerSetter from '@helpers/listenerSetter';
import mediaSizes from '@helpers/mediaSizes';
import memoizeAsyncWithTTL from '@helpers/memoizeAsyncWithTTL';
import {getMiddleware} from '@helpers/middleware';
import debounce from '@helpers/schedulers/debounce';
import {BatchProcessor} from '@helpers/sortedList';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import {PEER_CHANGED_ERROR, nextQueueId} from '@components/chat/bubbles/shared';
import backend from '@backend';

export {
  USER_REACTIONS_INLINE,
  TEST_BUBBLES_DELETION,
  SERVICE_AS_REGULAR,
  STICKY_OFFSET,
  shouldShowBubbleSenderName,
  shouldShowSenderNameAboveForward,
  createForwardedHeader,
  makeFullMid,
  splitFullMid
} from '@components/chat/bubbles/shared';

export default class ChatBubbles {
    constructor(chat, managers) {
        var _a, _b;
        this.chat = chat;
        this.managers = managers;
        // public messagesCount: number = -1;
        this.unreadOut = new Set();
        this.needUpdate = []; // if need wrapSingleMessage
        this.bubbles = {};
        /** bubble → cancel of its active text highlight (search query / quote), see `highlightBubbleText` */
        this.bubbleTextHighlights = new WeakMap();
        this.skippedMids = new Set();
        this.bubblesNewByGroupedId = {};
        this.bubblesNew = {};
        this.dateMessages = {};
        this.currentlyTypingMessages = {};
        this.scrolledDown = true;
        this.isScrollingTimeout = 0;
        this.unreaded = new Map();
        this.unreadedContent = new Map();
        this.unreadedSeen = new Set();
        this.unreadedContentSeen = new Set();
        this.preloader = null;
        // private messagesQueueOnRender: () => void = null;
        this.messagesQueueOnRenderAdditional = null;
        this.firstUnreadBubble = null;
        this.middlewareHelper = getMiddleware();
        this.followStack = [];
        this.isHeavyAnimationInProgress = false;
        this.isFirstLoad = true;
        this.passEntities = {};
        this.viewsMids = new Set();
        this.readMetricsBubbles = new Map();
        this.lastReadMetricsActivity = 0;
        this.isTopPaddingSet = false;
        this.ephemeralHistoryLoaded = false;
        this.ephemeralHistoryGeneration = 0;
        this.pendingEphemeralHistory = 0;
        this.reflowWasAtEnd = true;
        this.appWindowUnsubs = [];
        this.renderingMessages = new Set();
        this.pendingRenderMessages = new Map();
        this.bubblesToEject = new Set();
        this.bubblesToReplace = new Map(); // TO -> FROM
        this.setPeerTempId = 0;
        this.renderNewPromises = new Set();
        this.extendedMediaMessages = new Set();
        // Coalesces the per-bubble read-cursor cross-worker round-trip: every non-unread
        // bubble in a group/channel render burst asks for the SAME peer/thread read
        // cursor, so memoize the in-flight promise for the burst and reuse it. TTL 0 →
        // the entry is dropped on the next macrotask after the fetch settles, so a
        // later, distinct render pass re-reads a fresh value.
        this.getRenderReadMaxId = memoizeAsyncWithTTL((peerId, threadId) => backend.messages.getInboxReadMaxId(peerId, threadId), ([peerId, threadId]) => peerId + '_' + (threadId || ''), 0);
        // private reactions: Map<number, ReactionsElement>;
        this.updateLocalOnEdit = new Map();
        this.logsByBubble = new WeakMap();
        this.logsBubbleByMid = new Map();
        this.contexts = new Map();
        this.webPageClickCallbacks = new WeakMap();
        this.webPageVideoInfo = new WeakMap();
        // Snapshot the scroll position (the top visible bubble + its offset from the container top) so it can
        // be re-pinned after a reflow rewraps the bubbles. Container-relative on purpose — see reflowAnchor.
        this.guestChatHintShown = false;
        // * hint explaining guest bots: shown above the "<Bot> for <Visitor>" name of the first guest-chat
        // * message that scrolls into view (iOS shows it in any chat type, at most twice — see
        // * TelegramUI/…/ChatControllerDisplayGuestChatMessageTooltip)
        this.initScrollHandlers();
        this.initBubbleObservers();
        this.initInteractionHandlers();
        this.initBatchProcessorHandler();
        this.sponsoredMessagesMids = [];
        this.sponsoredMessages = [];
        this.sponsoredMessagesAvailable = [];
        this.sponsoredMessageEvery = 0;
        this.messagesSinceLastSponsored = 0;
        this.sponsoredAfterMids = new Map();
        this.sponsoredMessagesLoaded = false;
        this.log = this.chat.log;
        // this.chat.log.error('Bubbles construction');
        this.listenerSetter = new ListenerSetter();
        // --- scroll preservation across viewport reflows (window/PiP-window resize, PiP pop-in/out) ---
        this.saveReflowScrollDebounced = debounce(this.saveReflowScroll, 200, false, true);
        // PiP pop-in/out: snapshot the scroll BEFORE the window flips (DOM still at the old size, nothing
        // reflowed), then re-pin once the moved DOM has settled in the new window (rAF; two frames safe).
        this.appWindowUnsubs.push(onBeforeAppWindowChange(this.saveReflowScroll));
        this.appWindowUnsubs.push(onAppWindowChange(() => {
            const win = getAppWindow();
            win.requestAnimationFrame(() => win.requestAnimationFrame(() => {
                var _a;
                this.restoreReflowScroll();
                this.reflowWasWidth = (_a = this.scrollable) === null || _a === void 0 ? void 0 : _a.container.offsetWidth;
            }));
        }));
        // Window / PiP-window resize: mediaSizes fires on the active window's resize. Re-pin only when the
        // bubbles container actually changed width — a width change is what rewraps them; pure-height
        // changes (e.g. the keyboard) are already handled by the height-tracking ResizeObserver.
        this.listenerSetter.add(mediaSizes)('resize', () => {
            var _a;
            const width = (_a = this.scrollable) === null || _a === void 0 ? void 0 : _a.container.offsetWidth;
            if(!width)
                return;
            if(this.reflowWasWidth !== undefined && width !== this.reflowWasWidth) {
                this.restoreReflowScroll();
            }
            this.reflowWasWidth = width;
        });
        // cache the viewer's own country code (from the warm main-thread user cache), to
        // format shared-contact phones that lack their country code without misreading the
        // leading digits (#30681); the self user is always cached by chat-construction time
        const myPhone = (_a = apiManagerProxy.getUser(rootScope.myId.toUserId())) === null || _a === void 0 ? void 0 : _a.phone;
        this.myCountryCode = myPhone ? (_b = formatPhoneNumber(myPhone).code) === null || _b === void 0 ? void 0 : _b.country_code : undefined;
        this.constructBubbles();
        // * constructor end
        this.batchProcessor = new BatchProcessor({
            log: this.log,
            process: this.processBatch,
            possibleError: PEER_CHANGED_ERROR
        });
        this.preloader = new ProgressivePreloader({
            cancelable: false
        });
        this.lazyLoadQueue = new LazyLoadQueue(undefined, true);
        this.lazyLoadQueue.queueId = nextQueueId();
        this.changedMids = new Map();
        this.pendingSlowModeQueue = new Map();
        // this.reactions = new Map();
        // * events
        // will call when sent for update pos
        this.initBubbleListeners();
    }
    get peerId() {
        return this.chat.peerId;
    }
    get messagesQueuePromise() {
        return this.batchProcessor.queuePromise;
    }
    finishPeerChange() {
        const snapshot = readChatChromeSnapshot(this.peerId, {getAppConfig: () => this.chat.appConfig || {}});
        const canWrite = snapshot.canSend;
        const hasMessages = this.chat.hasMessages();
        const middleware = this.getMiddleware();
        const {isBroadcast, isLikeGroup, peerId, isTemporaryThread, noInput} = this.chat;
        return () => {
            this.chatInner.classList.toggle('has-rights', canWrite);
            this.container.classList.toggle('is-chat-input-hidden', !canWrite && !this.chat.appConfig.freeze_since_date);
            const tmpThreadCls = 'is-temporary-thread';
            if(!isTemporaryThread && this.container.classList.contains(tmpThreadCls)) {
                setTimeout(() => {
                    if(!middleware())
                        return;
                    this.container.classList.remove(tmpThreadCls);
                }, 200); // leave some time for the message to appear
            }
            if(isTemporaryThread) {
                this.container.classList.add(tmpThreadCls);
            }
            [this.chatInner, this.remover].forEach((element) => {
                element.classList.toggle('is-chat', isLikeGroup);
                element.classList.toggle('no-messages', !hasMessages);
                element.classList.toggle('with-message-avatars', isVerificationBot(peerId));
                element.classList.toggle('is-broadcast', isBroadcast);
            });
            this.restoreUgramDeletedMessages();
            this.createResizeObserver();
            // Baseline the container width now (the chat is laid out) so the very first window resize
            // already detects the width change and re-pins scroll, instead of just setting the baseline.
            this.reflowWasWidth = this.scrollable.container.offsetWidth || this.reflowWasWidth;
        };
    }
}

Object.assign(
  ChatBubbles.prototype,
  BubblesInteractionsMixin,
  BubblesReplySwipeMixin,
  BubblesUpdatesMixin,
  BubblesObserversMixin,
  BubblesScrollAndHighlightMixin,
  BubblesLifecycleMixin,
  BubblesPeerSetupMixin,
  BubblesHistoryLoaderMixin,
  BubblesPlaceholdersAndLocalMixin,
  BubblesMediaAndLookupMixin,
  BubblesRenderServiceMixin,
  BubblesRenderWebPageMixin,
  BubblesRenderMediaCoreMixin,
  BubblesRenderMediaExtrasMixin,
  BubblesRenderHeaderAndFooterMixin,
  BubblesRenderMessageMixin
);
