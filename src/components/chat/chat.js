var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { APP_TABS } from '@lib/appImManager';
import EventListenerBase from '@helpers/eventListenerBase';
import { logger, LogTypes } from '@lib/logger';
import rootScope from '@lib/rootScope';
import appSidebarRight from '@components/sidebarRight';
import ChatBubbles, { splitFullMid } from '@components/chat/bubbles';
import ChatContextMenu from '@components/chat/contextMenu';
import ChatInput from '@components/chat/input';
import ChatSelection from '@components/chat/selection';
import ChatTopbar from '@components/chat/topbar';
import { HIDDEN_PEER_ID, NULL_PEER_ID, REPLIES_HIDDEN_CHANNEL_ID, REPLIES_PEER_ID, SEND_PAID_WITH_STARS_DELAY, SERVICE_PEER_ID, VERIFICATION_CODES_BOT_ID } from '@appManagers/constants';
import { AppPrivateSearchTab } from '@components/solidJsTabs/tabs';
import mediaSizes, { ScreenSize } from '@helpers/mediaSizes';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import themeController from '@helpers/themeController';
import noop from '@helpers/noop';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import animationIntersector from '@components/animationIntersector';
import apiManagerProxy from '@lib/apiManagerProxy';
import deferredPromise from '@helpers/cancellablePromise';
import { isDialog } from '@appManagers/utils/dialogs/isDialog';
import getDialogKey from '@appManagers/utils/dialogs/getDialogKey';
import getHistoryStorageKey, { getHistoryStorageType } from '@appManagers/utils/messages/getHistoryStorageKey';
import isForwardOfForward from '@appManagers/utils/messages/isForwardOfForward';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import { getMiddleware } from '@helpers/middleware';
import { createEffect, createMemo, createRoot, createSignal, on, onCleanup, untrack } from 'solid-js';
import TopbarSearch from '@components/chat/topbarSearch';
import createUnifiedSignal from '@helpers/solid/createUnifiedSignal';
import liteMode from '@helpers/liteMode';
import useFullPeer from '@hooks/useFullPeer';
import { useAppConfig, useAppState } from '@stores/appState';
import { unwrap } from 'solid-js/store';
import callbackify from '@helpers/callbackify';
import useIsNightTheme from '@hooks/useIsNightTheme';
import useStars, { setReservedStars } from '@stores/stars';
import PopupElement from '@components/popups';
import PopupStars from '@components/popups/stars';
import { getPendingPaidReactionKey, PENDING_PAID_REACTION_SENT_ABORT_REASON, PENDING_PAID_REACTIONS } from '@components/chat/reactions';
import showUndoablePaidTooltip, {paidReactionLangKeys} from '@components/chat/undoablePaidTooltip.js';
import namedPromises from '@helpers/namedPromises';
import { getCurrentNewMediaPopup } from '@components/popups/newMedia';
import PriceChangedInterceptor from '@components/chat/priceChangedInterceptor';
import { isVerificationBot } from '@components/chat/utils';
import { isSensitive } from '@helpers/restrictions';
import { isTempId } from '@appManagers/utils/messages/isTempId';
import { usePeer } from '@helpers/solid/peers';
import { useAppSettings } from '@helpers/solid/appSettings';
import useHistoryStorage from '@helpers/solid/useHistoryStorage';
import useAutoDownloadSettings from '@hooks/useAutoDownloadSettings';
import usePeerTranslation from '@helpers/solid/usePeerTranslation';
import debounce from '@helpers/schedulers/debounce';
import appNavigationController from '@components/appNavigationController';
import { LEFT_COLUMN_ACTIVE_CLASSNAME } from '@components/sidebarLeft';
import SolidJSHotReloadGuardProvider from '@lib/solidjs/hotReloadGuardProvider';
import hasRights from '@appManagers/utils/chats/hasRights';
import { ChatType } from '@components/chat/chatType';
import { animateSingle } from '@helpers/animation';
export const CHAT_SEARCH_KEYS = ['query', 'isCacheableSearch', 'isPublicHashtag', 'savedReaction', 'fromPeerId', 'inputFilter', 'hashtagType'];
export default class Chat extends EventListenerBase {
    // public requestHistoryOptionsPart: RequestHistoryOptions;
    constructor(appImManager, managers, isMainChat, excludeParts = {}) {
        super();
        this.appImManager = appImManager;
        this.managers = managers;
        this.isMainChat = isMainChat;
        this.excludeParts = excludeParts;
        /**
         * True while this chat is off-screen on mobile (the chat list or profile tab is shown instead
         * of the chat). A theme/wallpaper that finishes loading in this window must NOT drive the
         * global background — otherwise opening a chat, then backing out before its theme loads, still
         * flips the background once the slow load lands. Reset on peer change, re-asserted when the
         * chat returns on screen (see `setBackgroundHidden`). Driven by the `tab_changing` listener.
         */
        this.backgroundHidden = false;
        this.staticMessages = [];
        this.chatInputSurplusPx = 0;
        this.pinnedFloatingHeightPx = 0;
        this.canManageAutoDelete = () => __awaiter(this, void 0, void 0, function* () {
            const specialChats = [REPLIES_PEER_ID, REPLIES_HIDDEN_CHANNEL_ID.toPeerId(), VERIFICATION_CODES_BOT_ID, HIDDEN_PEER_ID, SERVICE_PEER_ID, rootScope.myId];
            if (specialChats.includes(this.peerId))
                return false;
            if (this.peerId.isUser())
                return true;
            const { chat, isMonoforum } = yield namedPromises({
                chat: this.managers.appChatsManager.getChat(this.peerId.toChatId()),
                isMonoforum: this.managers.appChatsManager.isMonoforum(this.peerId.toChatId())
            });
            return !isMonoforum && hasRights(chat, 'change_info');
        });
        this.log = logger('CHAT', LogTypes.Log | LogTypes.Warn | LogTypes.Debug | LogTypes.Error);
        // this.log = logger('CHAT', LogTypes.Warn | LogTypes.Error);
        this.log.warn('constructor');
        this.type = ChatType.Chat;
        this.animationGroup = `chat-${Math.round(Math.random() * 65535)}`;
        this.middlewareHelper = getMiddleware();
        this.destroyMiddlewareHelper = getMiddleware();
        if (!this.excludeParts.elements) {
            this.container = document.createElement('div');
            this.container.classList.add('chat', 'tabs-tab');
        }
        this.peerIdSignal = createSignal(this.peerId = NULL_PEER_ID);
        this.chatPaddingTop = createSignal(0);
        this.chatPaddingBottom = createSignal(0);
        this.recomputePaddings();
        this.sharedMediaTabs = [];
        createRoot((dispose) => {
            this.destroyMiddlewareHelper.onDestroy(dispose);
            this.stars = useStars();
            [this.appState, this.setAppState] = useAppState();
            [this.appSettings, this.setAppSettings] = useAppSettings();
            this.appConfig = useAppConfig();
            this.fullPeer = createMemo(() => useFullPeer(this.peerIdSignal[0]())());
        });
    }
    get gradientRenderer() {
        return this.appImManager.appChatBackground.getActiveGradientRenderer();
    }
    updateChatInputHeight(surplus) {
        if (this.chatInputSurplusPx === surplus)
            return;
        this.preservePaddingScroll();
        this.chatInputSurplusPx = surplus;
        this.container.style.setProperty('--chat-input-height-surplus', surplus + 'px');
        this.recomputePaddings();
    }
    updatePinnedFloatingHeight(value) {
        var _a;
        if (this.pinnedFloatingHeightPx === value)
            return;
        const delta = value - this.pinnedFloatingHeightPx;
        this.pinnedFloatingHeightPx = value;
        const scrollable = (_a = this.bubbles) === null || _a === void 0 ? void 0 : _a.scrollable;
        const wasAtEnd = scrollable === null || scrollable === void 0 ? void 0 : scrollable.isScrolledToEnd;
        this.recomputePaddings();
        // Mobile-faithful (verified against iOS ListView + Android ChatActivity):
        // leave a mid-scroll position anchored. recomputePaddings grows the
        // in-scroller paddingTop, and the browser's own scroll anchoring keeps the
        // visible content put as it grows — so the plate slides in OVER the content
        // (which scrolls under it) rather than shoving it down. Both mobile clients
        // do exactly this; neither shifts the history when a top panel appears.
        // Only re-pin when the chat was glued to the bottom, so the newest message
        // stays in view — otherwise the grown paddingTop drifts it off the end.
        if (scrollable && wasAtEnd && delta > 0) {
            scrollable.setScrollPositionSilently(scrollable.scrollPosition + delta);
        }
    }
    preservePaddingScroll() {
        var _a;
        if (!this.bubbles ||
            !this.bubbles.scrollable.isScrolledToEnd /*  ||
        true */)
            return;
        (_a = this.preservePaddingScrollAbort) === null || _a === void 0 ? void 0 : _a.call(this);
        let finished = false;
        const timeout = setTimeout(() => {
            finished = true;
        }, 250);
        this.preservePaddingScrollAbort = () => {
            finished = true;
            clearTimeout(timeout);
            this.preservePaddingScrollAbort = undefined;
        };
        animateSingle(() => {
            if (finished) {
                return false;
            }
            this.bubbles.scrollable.setScrollPositionSilently(99999);
            return true;
        }, this.bubbles.scrollable.container);
        // const scrollSaver = this.bubbles.createScrollSaver(false);
        // scrollSaver.save();
        // const promise = new Promise<void>((resolve) => setTimeout(resolve, 250));
        // this.bubbles.animateSomethingWithScroll(promise, scrollSaver);
    }
    // Hands scroll control to an imminent new-message reveal (renderNewMessage →
    // scrollToEnd). Otherwise the pin above slams to the absolute bottom every frame
    // and swallows the reveal animation — most visibly when forwarding a tall message,
    // where the input helper collapse that triggers the pin coincides with the new bubble.
    cancelPreservePaddingScroll() {
        var _a;
        (_a = this.preservePaddingScrollAbort) === null || _a === void 0 ? void 0 : _a.call(this);
    }
    recomputePaddings() {
        var _a, _b, _c, _d;
        // const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const rem = 16;
        // Main chat reserves 4.5rem above + 4rem below for the floating topbar / pinned-plate
        // buffer and the chat-input plate. The preview shows neither — only the basic 3rem
        // topbar — so collapse to topbar-height + 0.5rem (page-chats-padding) on each side.
        // Handhelds drop those buffers too: the page inset shrinks to 8px so each floating
        // plate's inner edge sits at 56px (3rem + 0.5rem). Collapse both spacers to sit flush
        // (= --chat-padding-top / --chat-padding-bottom) instead of the wider desktop gap. Kept
        // in sync across mobile<->desktop transitions by the 'changeScreen' listener in init().
        const collapse = this.isPreview || mediaSizes.isMobile;
        const topBase = collapse ? 3.5 : 4.5;
        const bottomBase = collapse ? 3.5 : 4;
        const top = Math.round(topBase * rem + this.pinnedFloatingHeightPx);
        const bottom = Math.round(bottomBase * rem + this.chatInputSurplusPx);
        this.chatPaddingTop[1](top);
        this.chatPaddingBottom[1](bottom);
        if ((_a = this.bubbles) === null || _a === void 0 ? void 0 : _a.paddingTop)
            this.bubbles.paddingTop.style.height = top + 'px';
        if ((_b = this.bubbles) === null || _b === void 0 ? void 0 : _b.paddingBottom)
            this.bubbles.paddingBottom.style.height = bottom + 'px';
        (_d = (_c = this.bubbles) === null || _c === void 0 ? void 0 : _c.updateStickyIntersectorRootMargin) === null || _d === void 0 ? void 0 : _d.call(_c);
    }
    applyContainerTheme() {
        var _a;
        if (!this.container)
            return;
        const newTheme = (_a = this.currentTheme) !== null && _a !== void 0 ? _a : themeController.getTheme();
        themeController.applyTheme(newTheme, this.container);
    }
    publishBackground(transition = 'auto', onCachedStatus, deferReveal) {
        var _a;
        if (this !== this.appImManager.chat || this.backgroundHidden) {
            onCachedStatus === null || onCachedStatus === void 0 ? void 0 : onCachedStatus(true);
            deferReveal === null || deferReveal === void 0 ? void 0 : deferReveal(noop);
            return Promise.resolve();
        }
        const finalTransition = (_a = this.preferredBackgroundTransition) !== null && _a !== void 0 ? _a : transition;
        this.preferredBackgroundTransition = undefined;
        // When `deferReveal` is provided, stash the hsla and apply it as part of the bundled
        // reveal — otherwise `--message-highlighting-color` lands on the container ahead of the
        // staging-slot flip, and bubbles read the new highlighting color while the old wallpaper
        // is still on screen.
        let pendingHsla;
        const applyPendingHsla = () => {
            if (pendingHsla === undefined || !this.container)
                return;
            themeController.applyHighlightingColor({ hsla: pendingHsla, element: this.container });
        };
        return this.appImManager.appChatBackground.setBackground({
            theme: this.currentTheme,
            wallPaper: this.currentWallPaper,
            transition: finalTransition,
            onCachedStatus,
            // Scope the canvas-computed hsla to this chat's container so each chat's
            // bubbles see *their* highlighting color. Without this, root would carry
            // the most recently opened chat's value and leak into other chats whose
            // containers still inherit from `:root`.
            onHighlightColor: (hsla) => {
                if (deferReveal) {
                    pendingHsla = hsla;
                    return;
                }
                if (this.container) {
                    themeController.applyHighlightingColor({ hsla, element: this.container });
                }
            },
            deferReveal: deferReveal ? (slotReveal) => {
                // Bundle slot flip and hsla apply into one callback — caller invokes them together,
                // sync with the bubbles mount.
                deferReveal(() => {
                    slotReveal();
                    applyPendingHsla();
                });
            } : undefined
        });
    }
    setBackgroundHidden(hidden) {
        if (this.backgroundHidden === hidden) {
            return;
        }
        this.backgroundHidden = hidden;
        // Coming back on screen: re-assert our background. A theme that finished loading while we
        // were off-screen had its publish suppressed by `publishBackground`'s guard; surface it now.
        // `setBackground` short-circuits when the background is already current, so this is cheap.
        if (!hidden && this === this.appImManager.chat && this.peerId) {
            this.publishBackground('auto');
        }
    }
    _handleBackgrounds() {
        const log = this.log.bindPrefix('handleBackgrounds');
        const deferred = deferredPromise();
        // Wipe any leftover reveal from a previous peer change that errored out before
        // `bubbles.setPeer` reached `revealPreparedBackground`.
        this.pendingBackgroundReveal = undefined;
        this.pendingBackgroundRevealIsReal = false;
        this.bubblesRevealCalled = false;
        const publish = () => {
            const applyTheme = () => this.applyContainerTheme();
            // First publish in this peer-change scope owns the staging-slot reveal — it's the one
            // racing the bubbles mount. Later re-publishes (night toggle, fullPeer details update)
            // happen well after bubbles are settled, so they reveal inline as before.
            const isFirstPublish = !deferred.isFulfilled;
            // For not-cached wallpapers, `onCachedStatus(false)` resolves the deferred early with
            // `applyTheme` so `finishPeerChange` doesn't block on a slow image download — in that
            // case `applyTheme` runs via `callbacks.forEach` and must not also run in the bundled
            // reveal (would double-apply the heavy theme computation).
            let themeOwnedByCallbacks = false;
            const deferRevealCb = isFirstPublish ? (reveal) => {
                const isReal = reveal !== noop;
                // Bundle slot flip + theme apply so wallpaper, theme vars and `--message-highlighting-color`
                // (set inside `publishBackground`'s wrapped `onHighlightColor` → bundled into `reveal`)
                // all land in one sync block alongside the bubbles mount.
                const bundled = themeOwnedByCallbacks ? reveal : () => {
                    reveal();
                    applyTheme();
                };
                // Late stage: bubbles already mounted (e.g. not-cached wallpaper path where
                // `onCachedStatus(false)` resolved the deferred and bubbles ran ahead). Fire the
                // bundled reveal now — the SCSS fade transition still animates the slot in.
                if (this.bubblesRevealCalled) {
                    bundled();
                    return;
                }
                // Don't let a same-bg short-circuit (which hands back the `noop` sentinel) downgrade
                // a real pending reveal from an earlier publish in this peer-change scope.
                if (!isReal && this.pendingBackgroundRevealIsReal) {
                    return;
                }
                this.pendingBackgroundReveal = bundled;
                this.pendingBackgroundRevealIsReal = isReal;
            } : undefined;
            const promise = this.publishBackground('auto', (cached) => {
                if (!cached && !deferred.isFulfilled) {
                    // Cached canvas not ready yet — let `finishPeerChange` proceed without the bundled
                    // reveal (it'll fire late via `bubblesRevealCalled`); apply theme inline so bubbles
                    // mount against the new vars even before the wallpaper fades in.
                    themeOwnedByCallbacks = true;
                    deferred.resolve(applyTheme);
                }
            }, deferRevealCb);
            promise.then(() => {
                if (!deferred.isFulfilled) {
                    // Cached path: wallpaper fully staged. `applyTheme` is bundled into the reveal —
                    // resolve with `noop` so `callbacks.forEach` doesn't apply it ahead of the slot flip.
                    deferred.resolve(noop);
                }
                else {
                    // Subsequent publishes (night toggle, peer details change): canvas
                    // already settled, just apply theme inline now that it's painted.
                    applyTheme();
                }
            });
        };
        const getThemeByEmoticon = (emoticon) => {
            var _a;
            if (!emoticon) {
                return;
            }
            const { accountThemes } = appState;
            return (_a = accountThemes.themes) === null || _a === void 0 ? void 0 : _a.find((theme) => theme.emoticon === emoticon);
        };
        const update = () => {
            var _a, _b;
            const _fullPeer = fullPeer();
            let wallPaper;
            let theme;
            if (_fullPeer) {
                wallPaper = unwrap(_fullPeer.wallpaper);
                const emoticon = _fullPeer.theme_emoticon ||
                    ((_a = _fullPeer.theme) === null || _a === void 0 ? void 0 : _a.emoticon) ||
                    (wallPaper && ((_b = wallPaper.settings) === null || _b === void 0 ? void 0 : _b.emoticon));
                theme = unwrap(getThemeByEmoticon(emoticon));
                if (emoticon && theme) {
                    wallPaper = undefined;
                }
            }
            this.currentTheme = theme;
            this.currentWallPaper = wallPaper;
            log('updating', _fullPeer, theme, wallPaper);
            publish();
            createEffect(on(isNightTheme, update, { defer: true }));
        };
        const isNightTheme = useIsNightTheme();
        const fullPeer = useFullPeer(this.peerId);
        const [appState] = useAppState();
        createEffect(() => {
            update();
        });
        // Defensive: when the global theme toggles (day↔night, accent change),
        // chatBackground's own listener fires first and replaces props (dropping
        // our per-chat onHighlightColor). Re-apply the container theme and copy
        // the freshly-computed highlighting color from :root (where the canvas
        // already wrote it) onto our container so per-chat bubbles see the new
        // value instead of the stale cached one.
        const onThemeChanged = () => __awaiter(this, void 0, void 0, function* () {
            this.applyContainerTheme();
            yield this.appImManager.appChatBackground.getReadyPromise();
            if (!this.container)
                return;
            const rootHsla = getComputedStyle(document.documentElement).getPropertyValue('--message-highlighting-color').trim();
            if (rootHsla) {
                themeController.applyHighlightingColor({ hsla: rootHsla, element: this.container });
            }
        });
        rootScope.addEventListener('theme_changed', onThemeChanged);
        onCleanup(() => rootScope.removeEventListener('theme_changed', onThemeChanged));
        return deferred;
    }
    /**
     * Run the pending wallpaper flip + theme apply + `--message-highlighting-color` apply
     * bundle, if any, synchronously. Called from `bubbles.setPeer` in the same sync block as
     * `scrollable.replaceChildren` so all chat-visual state lands with the bubbles mount in one
     * paint frame instead of bleeding the new highlighting/wallpaper onto the old bubbles first.
     *
     * Idempotent: clears the pending bundle after invocation. Setting `bubblesRevealCalled`
     * also flips `_handleBackgrounds` into late-stage mode for any `deferReveal` callback that
     * arrives afterwards (not-cached wallpaper path).
     */
    revealPreparedBackground() {
        const reveal = this.pendingBackgroundReveal;
        this.pendingBackgroundReveal = undefined;
        this.pendingBackgroundRevealIsReal = false;
        this.bubblesRevealCalled = true;
        reveal === null || reveal === void 0 ? void 0 : reveal();
    }
    handleBackgrounds() {
        if (this.type === ChatType.Stories || this.isPreview) {
            return Promise.resolve(noop);
        }
        return createRoot((dispose) => {
            this.middlewareHelper.get().onClean(dispose);
            return this._handleBackgrounds();
        });
    }
    setType(type) {
        this.type = type;
    }
    init( /* peerId: PeerId */) {
        // this.initPeerId = peerId;
        this.topbar = new ChatTopbar(this, appSidebarRight, this.managers);
        this.bubbles = new ChatBubbles(this, this.managers);
        this.input = new ChatInput(this, this.appImManager, this.managers, 'chat-input-main');
        this.contextMenu = new ChatContextMenu(this, this.managers);
        this.selection = new ChatSelection(this, this.bubbles, this.input, this.managers);
        this.priceChangedInterceptor = new PriceChangedInterceptor({
            chat: this,
            listenerSetter: this.bubbles.listenerSetter,
            managers: this.managers
        });
        this.topbar.constructUtils();
        this.topbar.constructPeerHelpers();
        this.topbar.construct();
        this.input.construct();
        this.bubbles.constructPeerHelpers();
        this.input.constructPeerHelpers();
        this.priceChangedInterceptor.init();
        if (!IS_TOUCH_SUPPORTED) {
            this.bubbles.setReactionsHoverListeners();
        }
        this.bubbles.attachContainerListeners();
        this.bubblesViewport = document.createElement('div');
        this.bubblesViewport.classList.add('bubbles-viewport', 'disable-hover');
        this.container.append(this.topbar.container, this.bubbles.container, this.bubblesViewport, this.input.chatInput);
        this.bubbles.listenerSetter.add(rootScope)('dialog_migrate', ({ migrateFrom, migrateTo }) => {
            if (this.peerId === migrateFrom) {
                this.setPeer({ peerId: migrateTo });
            }
        });
        // Spacer heights depend on the screen (desktop reserves a wider floating-plate buffer
        // than handheld), so recompute them when crossing the mobile boundary. See recomputePaddings().
        this.bubbles.listenerSetter.add(mediaSizes)('changeScreen', () => {
            this.recomputePaddings();
        });
        if (!this.isPreview) {
            // Preview popup owns its own lifecycle — these callbacks talk to the main appImManager
            // and would close the *real* chat behind the popup if the previewed dialog got dropped.
            this.bubbles.listenerSetter.add(rootScope)('dialog_drop', (dialog) => {
                if (dialog.peerId === this.peerId && (isDialog(dialog) || this.threadId === getDialogKey(dialog))) {
                    this.appImManager.setPeer({ isDeleting: true });
                }
            });
            this.bubbles.listenerSetter.add(rootScope)('monoforum_dialogs_drop', ({ ids, parentPeerId }) => {
                if (parentPeerId === this.peerId && ids.includes(this.monoforumThreadId)) {
                    this.appImManager.setPeer({ isDeleting: true });
                }
            });
        }
        this.bubbles.listenerSetter.add(rootScope)('chat_update', (chatId) => __awaiter(this, void 0, void 0, function* () {
            const { peerId } = this;
            if (peerId.isAnyChat() && peerId.toChatId() === chatId) {
                const { starsAmount, isAnonymousSending, canManageDirectMessages } = yield namedPromises({
                    starsAmount: this.managers.appChatsManager.getStarsAmount(chatId),
                    isAnonymousSending: this.managers.appMessagesManager.isAnonymousSending(peerId),
                    canManageDirectMessages: this.managers.appPeersManager.canManageDirectMessages(peerId)
                });
                if (peerId === this.peerId) {
                    this.canManageDirectMessages = canManageDirectMessages;
                    this.isAnonymousSending = isAnonymousSending;
                    this.updateStarsAmount(starsAmount);
                }
            }
        }));
        this.bubbles.listenerSetter.add(rootScope)('botforum_pending_topic_created', ({ peerId, tempId, newId }) => {
            if (peerId !== this.peerId || (this.threadId && this.threadId !== tempId))
                return;
            !newId && this.input.clearInput();
            this.setPeer({
                peerId,
                threadId: newId || tempId,
                fromTemporaryThread: !!newId
            });
        });
        const freezeObservers = (freeze) => {
            const cb = () => {
                var _a;
                (_a = this.bubbles.observer) === null || _a === void 0 ? void 0 : _a.toggleObservingNew(freeze);
                animationIntersector.toggleIntersectionGroup(this.animationGroup, freeze);
                if (freeze) {
                    animationIntersector.checkAnimations(freeze, this.animationGroup);
                }
            };
            if (!freeze) {
                setTimeout(() => {
                    cb();
                }, 400);
            }
            else {
                cb();
            }
        };
        this.bubbles.listenerSetter.add(this.appImManager)('chat_changing', ({ to }) => {
            freezeObservers(to !== this);
        });
        this.bubbles.listenerSetter.add(this.appImManager)('tab_changing', (tabId) => {
            const offScreenOnMobile = tabId !== APP_TABS.CHAT && mediaSizes.activeScreen === ScreenSize.mobile;
            freezeObservers(this.appImManager.chat !== this || offScreenOnMobile);
            this.setBackgroundHidden(offScreenOnMobile);
        });
        const setInChatQueryDebounced = debounce((query) => {
            this.bubbles.setInChatQuery(query);
        }, 300, false, true);
        const hasInChatQuery = () => this.type === ChatType.Logs;
        this.searchSignal = createUnifiedSignal();
        createRoot((dispose) => {
            this.middlewareHelper.get().onDestroy(dispose);
            const animateElements = (topbarSearch, visible) => __awaiter(this, void 0, void 0, function* () {
                const animate = liteMode.isAvailable('animations') /*  && !this.setPeerPromise */;
                const keyframes = [{ opacity: 0 }, { opacity: 1 }];
                const options = { fill: 'forwards', duration: animate ? 200 : 0, easing: 'ease-in-out' };
                if (!visible) {
                    keyframes.reverse();
                }
                const elements = this.topbar.container.querySelectorAll('.content, .chat-utils');
                const promises = [];
                const promise = topbarSearch.animate(keyframes, options).finished;
                keyframes.reverse();
                const otherPromises = Array.from(elements).map((element) => element.animate(keyframes, options).finished);
                promises.push(promise, ...otherPromises);
                return Promise.all(promises);
            });
            const [needSearch, setNeedSearch] = createSignal(false);
            const [query, setQuery] = createSignal('', { equals: false });
            const [filterPeerId, setFilterPeerId] = createSignal(undefined, { equals: false });
            const [reaction, setReaction] = createSignal(undefined, { equals: false });
            createEffect((topbarSearch) => {
                if (!needSearch()) {
                    if (!topbarSearch) {
                        return;
                    }
                    animateElements(topbarSearch, false).then(() => {
                        topbarSearch.remove();
                    });
                    return;
                }
                topbarSearch = untrack(() => TopbarSearch({
                    chat: this,
                    chatType: this.type,
                    peerId: this.peerId,
                    // TODO: Check here for monoforumThreadId
                    threadId: this.threadId,
                    canFilterSender: this.type !== ChatType.Logs && this.isAnyGroup,
                    query,
                    filterPeerId,
                    reaction,
                    noList: hasInChatQuery(),
                    onValueChange: hasInChatQuery() ? setInChatQueryDebounced : undefined,
                    onClose: () => {
                        this.searchSignal(undefined);
                        this.bubbles.setInChatQuery('');
                    },
                    onDatePick: this.type === ChatType.Logs ? undefined : (timestamp) => {
                        this.bubbles.onDatePick(timestamp);
                    },
                    onActive: (active, showingReactions, isSmallScreen) => {
                        const className = 'is-search-active';
                        const isActive = !!(active && (showingReactions || isSmallScreen));
                        const wasActive = this.container.classList.contains(className);
                        if (wasActive === isActive) {
                            return;
                        }
                        const scrollSaver = this.bubbles.createScrollSaver();
                        scrollSaver.save();
                        this.container.classList.toggle(className, !isSmallScreen && isActive);
                        this.topbar.setFloating();
                        this.topbar.container.classList.toggle('hide-pinned', isSmallScreen);
                        scrollSaver.restore();
                    },
                    onSearchTypeChange: () => {
                        this.ignoreSearchCleaning = true;
                    }
                }));
                this.topbar.container.append(topbarSearch);
                animateElements(topbarSearch, true);
                return topbarSearch;
            });
            createEffect(() => {
                const s = this.searchSignal();
                setQuery(s === null || s === void 0 ? void 0 : s.query);
                setFilterPeerId(s === null || s === void 0 ? void 0 : s.filterPeerId);
                setReaction(s === null || s === void 0 ? void 0 : s.reaction);
                setNeedSearch(!!s);
            });
        });
    }
    beforeDestroy() {
        var _a;
        this.destroyPromise = deferredPromise();
        this.bubbles.cleanup();
        (_a = this.searchSignal) === null || _a === void 0 ? void 0 : _a.call(this, undefined);
    }
    destroy() {
        // const perf = performance.now();
        var _a, _b, _c, _d, _e, _f, _g;
        (_a = this.destroyPromise) === null || _a === void 0 ? void 0 : _a.resolve();
        this.destroySharedMediaTab();
        (_b = this.topbar) === null || _b === void 0 ? void 0 : _b.destroy();
        (_c = this.bubbles) === null || _c === void 0 ? void 0 : _c.destroy();
        (_d = this.input) === null || _d === void 0 ? void 0 : _d.destroy();
        (_e = this.contextMenu) === null || _e === void 0 ? void 0 : _e.destroy();
        (_f = this.selection) === null || _f === void 0 ? void 0 : _f.attachListeners(undefined, undefined);
        this.destroyMiddlewareHelper.destroy();
        this.topbar =
            this.bubbles =
                this.input =
                    this.contextMenu =
                        this.selection =
                            undefined;
        (_g = this.container) === null || _g === void 0 ? void 0 : _g.remove();
        this.changeHistoryStorageKey(undefined, undefined);
        // this.log.error('Chat destroy time:', performance.now() - perf);
    }
    cleanup(helperToo = true) {
        var _a, _b, _c, _d, _e;
        (_a = this.input) === null || _a === void 0 ? void 0 : _a.cleanup(helperToo);
        (_b = this.topbar) === null || _b === void 0 ? void 0 : _b.cleanup();
        (_c = this.selection) === null || _c === void 0 ? void 0 : _c.cleanup();
        (_d = this.priceChangedInterceptor) === null || _d === void 0 ? void 0 : _d.cleanup();
        if (this.ignoreSearchCleaning)
            this.ignoreSearchCleaning = undefined;
        else
            (_e = this.searchSignal) === null || _e === void 0 ? void 0 : _e.call(this, undefined);
    }
    get isForumTopic() {
        return !!(this.isForum && this.threadId);
    }
    get isSensitive() {
        return isSensitive(this.peer.restriction_reason || []);
    }
    onChangePeer(options, m) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c, _d, _e, _f, _g;
            // spot
            const { peerId, threadId } = options;
            if (!this.excludeParts.elements) {
                const searchTab = appSidebarRight.getTab(AppPrivateSearchTab);
                searchTab === null || searchTab === void 0 ? void 0 : searchTab.close();
            }
            const isForum = apiManagerProxy.isForum(peerId);
            const isBotforum = apiManagerProxy.isBotforum(peerId);
            const canManageBotforumTopics = apiManagerProxy.canManageBotforumTopics(peerId);
            if (threadId && !isForum && !isBotforum) {
                options.type = options.peerId === rootScope.myId ? ChatType.Saved : ChatType.Discussion;
            }
            if (options.query) {
                options.type = ChatType.Search;
            }
            const type = (_a = options.type) !== null && _a !== void 0 ? _a : ChatType.Chat;
            this.setType(type);
            const { noForwards, isRestricted, isLikeGroup, isRealGroup, isMegagroup, isBroadcast, isChannel, isBot, isAnonymousSending, isUserBlocked, isPremiumRequired, starsAmount, chat, canManageDirectMessages } = yield m(namedPromises({
                noForwards: this.managers.appPeersManager.noForwards(peerId),
                isRestricted: this.managers.appPeersManager.isPeerRestricted(peerId),
                isLikeGroup: this._isLikeGroup(peerId),
                isRealGroup: this.managers.appPeersManager.isAnyGroup(peerId),
                isMegagroup: this.managers.appPeersManager.isMegagroup(peerId),
                isBroadcast: this.managers.appPeersManager.isBroadcast(peerId),
                isChannel: this.managers.appPeersManager.isChannel(peerId),
                isBot: this.managers.appPeersManager.isBot(peerId),
                isAnonymousSending: this.managers.appMessagesManager.isAnonymousSending(peerId),
                isUserBlocked: peerId.isUser() && this.managers.appProfileManager.isCachedUserBlocked(peerId),
                isPremiumRequired: this.isPremiumRequiredToContact(peerId),
                starsAmount: this.managers.acknowledged.appPeersManager.getStarsAmount(peerId),
                chat: peerId.isAnyChat() && this.peer,
                canManageDirectMessages: this.managers.appPeersManager.canManageDirectMessages(peerId)
            }, this.log));
            // ! WARNING: TEMPORARY, HAVE TO GET TOPIC
            if (isForum && threadId) {
                yield m(this.managers.dialogsStorage.getForumTopicOrReload(peerId, threadId));
            }
            this.noForwards = noForwards;
            this.isLikeGroup = isLikeGroup;
            this.isAnyGroup = isRealGroup;
            this.isMegagroup = isMegagroup;
            this.isBroadcast = isBroadcast;
            this.isChannel = isChannel;
            this.isBot = isBot;
            this.isForum = isForum;
            this.isAllMessagesForum = isForum && !threadId;
            this.isAnonymousSending = isAnonymousSending;
            this.isUserBlocked = isUserBlocked;
            this.isPremiumRequired = isPremiumRequired;
            this.isMonoforum = !!((chat === null || chat === void 0 ? void 0 : chat._) === 'channel' && ((_b = chat === null || chat === void 0 ? void 0 : chat.pFlags) === null || _b === void 0 ? void 0 : _b.monoforum));
            this.isBotforum = isBotforum;
            this.canManageDirectMessages = canManageDirectMessages;
            this.canManageBotforumTopics = canManageBotforumTopics;
            if (starsAmount.cached) {
                this.starsAmount = yield starsAmount.result;
            }
            else {
                const middleware = this.middlewareHelper.get();
                starsAmount.result.then((starsAmount) => {
                    if (!middleware()) {
                        return;
                    }
                    this.updateStarsAmount(starsAmount);
                });
            }
            this.isRestricted = isRestricted;
            if (this.selection) {
                this.selection.isScheduled = type === ChatType.Scheduled;
            }
            // NB: ChatType.Logs also has its own per-peer box (`${peerId}_logs`, via saveLogsMessage), but it's
            // intentionally NOT mapped here — it stays `_history`. The logs view works through other paths (bubbles
            // hold the message objects directly, and getMessageByPeer falls back to `… || _logs`), so wiring it to
            // `_logs` here would need the whole admin-log read path re-verified. If that's ever done, the scheduled
            // chokepoint in getMessage() can generalize to "own-peer non-history box".
            this.messagesStorageKey = `${this.peerId}_${this.type === ChatType.Scheduled ? 'scheduled' : 'history'}`;
            // this.container && this.container.classList.toggle('no-forwards', this.noForwards);
            if (!this.excludeParts.sharedMedia) {
                this.sharedMediaTab = appSidebarRight.createSharedMediaTab();
                this.sharedMediaTabs.push(this.sharedMediaTab);
                const linkedMonoforumId = (_e = (_d = ((chat === null || chat === void 0 ? void 0 : chat._) === 'channel' && ((_c = chat.pFlags) === null || _c === void 0 ? void 0 : _c.monoforum) && chat.linked_monoforum_id)) === null || _d === void 0 ? void 0 : _d.toPeerId) === null || _e === void 0 ? void 0 : _e.call(_d, true);
                this.sharedMediaTab.setPeer(this.monoforumThreadId || linkedMonoforumId || peerId, threadId);
            }
            (_f = this.input) === null || _f === void 0 ? void 0 : _f.clearHelper(); // костыль
            (_g = this.selection) === null || _g === void 0 ? void 0 : _g.cleanup(); // TODO: REFACTOR !!!!!!
        });
    }
    get requestHistoryOptionsPart() {
        const options = {
            peerId: this.peerId,
            threadId: this.threadId,
            monoforumThreadId: this.monoforumThreadId
        };
        CHAT_SEARCH_KEYS.forEach((key) => {
            // @ts-ignore
            options[key] = this[key];
        });
        if (this.hashtagType && this.hashtagType !== 'this') {
            options.peerId = NULL_PEER_ID;
            options.threadId = undefined;
            options.monoforumThreadId = undefined;
        }
        return options;
    }
    setPeer(options) {
        const { peerId, threadId, monoforumThreadId, messages, type } = options;
        if (!peerId) {
            this.inited = undefined;
        }
        else if (!this.inited) {
            if (this.init) {
                this.init( /* peerId */);
                this.init = null;
            }
            this.inited = true;
        }
        const samePeer = this.appImManager.isSamePeer(this, options);
        if (!samePeer) {
            this.appImManager.dispatchEvent('peer_changing', this);
            this.peerIdSignal[1](this.peerId = peerId || NULL_PEER_ID);
            this.threadId = threadId;
            this.monoforumThreadId = monoforumThreadId;
            // `onChangePeer` (async) only assigns `isForum` after awaiting the topic reload. Set it
            // synchronously here too so the `chat_update` listener in bubbles doesn't compare the new
            // peer against a stale `isForum` mid-transition and reset us to the forum root — which would
            // drop the threadId when opening a just-created topic in a cold (not-yet-warm) forum.
            this.isForum = apiManagerProxy.isForum(this.peerId);
            this.isTemporaryThread = isTempId(threadId);
            this.noInput = [ChatType.Static, ChatType.Logs].includes(type);
            this.middlewareHelper.clean();
            // A fresh peer change always shows the chat next, so its background must publish normally;
            // the off-screen suppression only guards a stale load from a peer we've already left.
            this.backgroundHidden = false;
            createRoot((dispose) => {
                this.middlewareHelper.get().onClean(dispose);
                this.peer = usePeer(peerId);
                this.peerTranslation = usePeerTranslation(peerId);
                createEffect(() => {
                    this.autoDownload = useAutoDownloadSettings(this.peer, this.appSettings);
                });
            });
        }
        else if (this.setPeerPromise) {
            return;
        }
        this.staticMessages = messages || [];
        if (!peerId) {
            this.peerIdSignal[1](this.peerId = 0);
            let promise;
            if (this === this.appImManager.chat) {
                this.currentTheme = undefined;
                this.currentWallPaper = undefined;
                promise = this.publishBackground('auto');
            }
            callbackify(promise, () => {
                appSidebarRight.toggleSidebar(false);
                this.cleanup(true);
                this.bubbles.setPeer({ peerId, samePeer: false, sameSearch: false });
                this.appImManager.dispatchEvent('peer_changed', this);
                if (!this.excludeParts.sharedMedia) {
                    appSidebarRight.replaceSharedMediaTab();
                    this.destroySharedMediaTab();
                    this.sharedMediaTab = undefined;
                }
            });
            return;
        }
        this.peerChanged = samePeer;
        let sameSearch = true;
        if (!samePeer || CHAT_SEARCH_KEYS.some((key) => options.hasOwnProperty(key))) {
            CHAT_SEARCH_KEYS.forEach((key) => {
                // @ts-ignore
                this[key] = options[key];
            });
            sameSearch = false;
        }
        const { requestHistoryOptionsPart } = this;
        const forKey = Object.assign({ type: getHistoryStorageType(requestHistoryOptionsPart) }, requestHistoryOptionsPart);
        this.changeHistoryStorageKey(getHistoryStorageKey(forKey), getHistoryStorageKey(Object.assign(Object.assign({}, forKey), { threadId: undefined })));
        if (options.fromTemporaryThread) {
            return Promise.resolve({
                cached: true,
                promise: this.finishPeerChange({
                    peerId,
                    middleware: () => {
                        return this.peerId === peerId && this.threadId === threadId;
                    }
                })
            });
        }
        const bubblesSetPeerPromise = this.bubbles.setPeer(Object.assign(Object.assign({}, options), { samePeer, sameSearch }));
        const setPeerPromise = this.setPeerPromise = bubblesSetPeerPromise.then((result) => {
            return result.promise;
        }).catch(noop).finally(() => {
            if (this.setPeerPromise === setPeerPromise) {
                this.setPeerPromise = null;
            }
        });
        return bubblesSetPeerPromise;
    }
    changeHistoryStorageKey(key, keyNoThreadId) {
        var _a;
        (_a = this.disposeHistoryStorage) === null || _a === void 0 ? void 0 : _a.call(this);
        this.disposeHistoryStorage = undefined;
        if (!key) {
            return;
        }
        this.disposeHistoryStorage = createRoot((dispose) => {
            this.historyStorage = useHistoryStorage(key);
            this.historyStorageNoThreadId = useHistoryStorage(keyNoThreadId);
            this.managers.appMessagesManager.toggleHistoryKeySubscription(key, true);
            onCleanup(() => {
                this.managers.appMessagesManager.toggleHistoryKeySubscription(key, false);
            });
            return dispose;
        });
    }
    destroySharedMediaTab(tab = this.sharedMediaTab) {
        if (!tab) {
            return;
        }
        indexOfAndSplice(this.sharedMediaTabs, tab);
        tab.destroy();
    }
    setMessageId(options = {}) {
        return this.setPeer(Object.assign({ peerId: this.peerId, threadId: this.threadId, monoforumThreadId: this.monoforumThreadId }, options));
    }
    finishPeerChange(options) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c;
            if (this.peerChanged)
                return;
            const peerId = this.peerId;
            this.peerChanged = true;
            this.wasAlreadyUsed = true;
            const { middleware } = options;
            this.cleanup(false);
            const sharedMediaTab = this.sharedMediaTab;
            const callbacksObj = yield namedPromises({
                topbar: (_a = this.topbar) === null || _a === void 0 ? void 0 : _a.finishPeerChange(options),
                bubbles: (_b = this.bubbles) === null || _b === void 0 ? void 0 : _b.finishPeerChange(),
                input: (_c = this.input) === null || _c === void 0 ? void 0 : _c.finishPeerChange(options),
                sharedMedia: sharedMediaTab === null || sharedMediaTab === void 0 ? void 0 : sharedMediaTab.fillProfileElements(),
                backgrounds: this.handleBackgrounds()
            }, this.log);
            const callbacks = Object.values(callbacksObj);
            sharedMediaTab === null || sharedMediaTab === void 0 ? void 0 : sharedMediaTab.loadSidebarMedia(true);
            if (!middleware()) {
                return;
            }
            callbacks.forEach((callback) => {
                callback === null || callback === void 0 ? void 0 : callback();
            });
            if (sharedMediaTab) {
                appSidebarRight.replaceSharedMediaTab(sharedMediaTab);
                this.sharedMediaTabs.filter((tab) => tab !== sharedMediaTab).forEach((tab) => this.destroySharedMediaTab(tab));
            }
            if (this.container) {
                this.container.dataset.type = this.type === ChatType.Search ? 'chat' : this.type;
                this.container.classList.toggle('can-click-date', [ChatType.Chat, ChatType.Discussion, ChatType.Saved].includes(this.type));
            }
            this.log.setPrefix('CHAT-' + peerId + '-' + this.type);
            if (this.isMainChat) {
                this.appImManager.dispatchEvent('peer_changed', this);
            }
        });
    }
    getMessage(mid) {
        if (typeof (mid) === 'string') {
            const { peerId, mid: _mid } = splitFullMid(mid);
            // scheduled messages live in a separate per-peer storage; resolving a bare id via
            // getMessageByPeer would hit history/global and return another chat's message, so for
            // our own scheduled peer read from this chat's (scheduled) storage instead
            if (this.type === ChatType.Scheduled && peerId === this.peerId) {
                return apiManagerProxy.getMessageFromStorage(this.messagesStorageKey, _mid);
            }
            return apiManagerProxy.getMessageByPeer(peerId, _mid);
        }
        return apiManagerProxy.getMessageFromStorage(this.messagesStorageKey, mid);
    }
    getMessageByPeer(peerId, mid) {
        if (!this.query) {
            return this.getMessage(mid);
        }
        return apiManagerProxy.getMessageByPeer(peerId, mid);
    }
    getMidsByMid(peerId, mid) {
        return __awaiter(this, void 0, void 0, function* () {
            return this.managers.appMessagesManager.getMidsByMessage(this.getMessageByPeer(peerId, mid));
        });
    }
    getHistoryStorage(ignoreThreadId) {
        return ignoreThreadId ? this.historyStorageNoThreadId : this.historyStorage;
        // return useHistoryStorage(ignoreThreadId ? this.historyStorageKeyNoThreadId : this.historyStorageKey);
        // return this.managers.appMessagesManager.getHistoryStorageTransferable({
        //   ...this.requestHistoryOptionsPart,
        //   threadId: ignoreThreadId ? undefined : this.threadId
        // }).then((historyStorageTransferable) => {
        //   return {
        //     ...historyStorageTransferable,
        //     history: SlicedArray.fromJSON<number>(historyStorageTransferable.historySerialized),
        //     searchHistory: historyStorageTransferable.searchHistorySerialized && SlicedArray.fromJSON<string>(historyStorageTransferable.searchHistorySerialized)
        //   };
        // });
    }
    hasMessages() {
        const { history } = this.getHistoryStorage(true);
        return !!history.length;
    }
    getDialogOrTopic() {
        return this.managers.dialogsStorage.getAnyDialog(this.peerId, (this.isForum || this.type === ChatType.Saved) && this.threadId);
    }
    getHistoryMaxId() {
        return this.getHistoryStorage().maxId;
    }
    // * used to define need of avatars
    _isLikeGroup(peerId) {
        return __awaiter(this, void 0, void 0, function* () {
            if (peerId === rootScope.myId)
                return true;
            if (peerId === REPLIES_PEER_ID)
                return true;
            if (this.type === ChatType.Search && this.hashtagType !== 'this')
                return true;
            if (this.type === ChatType.Logs)
                return true;
            const { isBotforum, isLikeGroup } = yield namedPromises({
                isLikeGroup: this.managers.appPeersManager.isLikeGroup(peerId),
                isBotforum: this.managers.appPeersManager.isBotforum(peerId)
            });
            return !isBotforum && isLikeGroup;
        });
    }
    resetSearch() {
        var _a;
        (_a = this.searchSignal) === null || _a === void 0 ? void 0 : _a.call(this, undefined);
    }
    initSearch(options = {}) {
        if (!this.peerId)
            return;
        options.query || (options.query = '');
        this.searchSignal(options);
    }
    canSend(action) {
        if (isVerificationBot(this.peerId))
            return Promise.resolve(false);
        if (this.type === ChatType.Saved && this.threadId !== this.peerId) {
            return Promise.resolve(false);
        }
        return this.managers.appMessagesManager.canSendToPeer(this.peerId, this.threadId, action);
    }
    isStartButtonNeeded() {
        return Promise.all([
            this.managers.appPeersManager.isBot(this.peerId),
            this.managers.appMessagesManager.getDialogOnly(this.peerId),
            this.getHistoryStorage(true),
            this.peerId.isUser() ? this.managers.appProfileManager.isCachedUserBlocked(this.peerId.toUserId()) : undefined,
            this.managers.appPeersManager.isBotforum(this.peerId)
        ]).then(([isBot, dialog, historyStorage, isUserBlocked, isBotforum]) => {
            if (!isBot || isVerificationBot(this.peerId) || isBotforum) {
                return false;
            }
            return (!dialog && !historyStorage.history.length) || isUserBlocked;
        });
    }
    isPremiumRequiredToContact(peerId = this.peerId) {
        if (!peerId.isUser()) {
            return Promise.resolve(false);
        }
        return this.managers.appUsersManager.getRequirementToContact(peerId.toUserId(), true)
            .then((requirement) => (requirement === null || requirement === void 0 ? void 0 : requirement._) === 'requirementToContactPremium');
    }
    getMessageSendingParams() {
        var _a, _b, _c, _d;
        return Object.assign(Object.assign({ peerId: this.peerId, threadId: this.threadId, updateStickersetOrder: this.appSettings.stickers.dynamicPackOrder }, (this.input && Object.assign(Object.assign(Object.assign(Object.assign({}, (this.input.getReplyTo() || false)), (this.input.suggestedPost ? {
            replyToMsgId: this.input.suggestedPost.changeMid
        } : {})), { scheduleDate: this.input.scheduleDate, scheduleRepeatPeriod: this.input.scheduleRepeatPeriod, silent: this.input.sendSilent, sendAsPeerId: this.input.sendAsPeerId, effect: this.input.effect(), suggestedPost: this.input.suggestedPost }), this.input.getEphemeralSendingParams()))), { replyToMonoforumPeerId: ((_b = (_a = this.input) === null || _a === void 0 ? void 0 : _a.suggestedPost) === null || _b === void 0 ? void 0 : _b.monoforumThreadId) || ((_d = (_c = this.input) === null || _c === void 0 ? void 0 : _c.getReplyTo()) === null || _d === void 0 ? void 0 : _d.replyToMonoforumPeerId) || this.monoforumThreadId, savedReaction: this.savedReaction });
    }
    isOurMessage(message) {
        var _a, _b;
        if (this.isMegagroup) {
            return !!message.pFlags.out;
        }
        if (message.fromId === rootScope.myId && !message.pFlags.post) {
            return true;
        }
        if ((_b = (_a = message.fwd_from) === null || _a === void 0 ? void 0 : _a.pFlags) === null || _b === void 0 ? void 0 : _b.saved_out) {
            return true;
            // const peer = apiManagerProxy.getPeer((message as Message.message).fwdFromId);
            // return !(peer as MTChat.channel)?.pFlags?.broadcast;
        }
        return false;
    }
    isOutMessage(message) {
        const fwdFrom = message.fwd_from;
        const isOut = this.isOurMessage(message) && (!fwdFrom || this.peerId !== rootScope.myId || this.threadId);
        return !!isOut;
    }
    isPinnedMessagesNeeded() {
        return this.type === ChatType.Chat || (this.isForum && this.type !== ChatType.Static && this.type !== ChatType.Logs);
    }
    isForwardOfForward(message) {
        // return isForwardOfForward(message);
        let is = isForwardOfForward(message);
        const fwdFrom = message.fwd_from;
        if (is &&
            fwdFrom.saved_from_id &&
            this.type === ChatType.Saved ? getPeerId(fwdFrom.saved_from_id) === this.threadId : false
        // getPeerId(fwdFrom.saved_from_id) === (this.type === ChatType.Saved ? this.threadId : this.peerId)
        ) {
            is = false;
        }
        return is;
    }
    getPostAuthor(message) {
        if (this.isLikeGroup) {
            return;
        }
        const fwdFrom = message.fwd_from;
        const isPost = !!(message.pFlags.post || ((fwdFrom === null || fwdFrom === void 0 ? void 0 : fwdFrom.post_author) && !this.isOutMessage(message)));
        if (!isPost) {
            return;
        }
        // if(isForwardOfForward(message) && !message.post_author) {
        //   return;
        // }
        // return message.post_author || (fwdFrom && (this.type !== ChatType.Saved || message.fwdFromId !== this.threadId) && fwdFrom.post_author);
        return message.post_author || (fwdFrom === null || fwdFrom === void 0 ? void 0 : fwdFrom.post_author);
    }
    canGiftPremium() {
        return __awaiter(this, void 0, void 0, function* () {
            const peerId = this.peerId;
            if (!peerId.isUser()) {
                return false;
            }
            const [canGiftPremium, isPremiumPurchaseBlocked] = yield Promise.all([
                this.managers.appProfileManager.canGiftPremium(this.peerId.toUserId()),
                apiManagerProxy.isPremiumPurchaseBlocked()
            ]);
            return peerId.isUser() && canGiftPremium && !isPremiumPurchaseBlocked;
        });
    }
    openWebApp(options) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            Object.assign(options, this.getMessageSendingParams());
            (_a = options.peerId) !== null && _a !== void 0 ? _a : (options.peerId = this.peerId);
            return this.appImManager.openWebApp(options);
        });
    }
    sendReaction(options) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const isPaidReaction = options.reaction._ === 'reactionPaid';
            const count = (_a = options.count) !== null && _a !== void 0 ? _a : 1;
            if (isPaidReaction) {
                const key = getPendingPaidReactionKey(options.message);
                let pending = PENDING_PAID_REACTIONS.get(key);
                const hadPending = !!pending;
                const requiredStars = (pending ? pending.count() : 0) + count;
                if (+this.stars() < requiredStars) {
                    if (pending) {
                        pending.abortController.abort();
                    }
                    PopupElement.createPopup(PopupStars, {
                        itemPrice: count,
                        onTopup: () => {
                            this.sendReaction(options);
                        },
                        purpose: 'reaction',
                        peerId: this.peerId,
                        spendPurposePeerId: this.peerId
                    });
                    return;
                }
                if (!pending) {
                    const [count, setCount] = createSignal(0);
                    const [sendTime, setSendTime] = createSignal(0);
                    const abortController = new AbortController();
                    abortController.signal.addEventListener('abort', () => {
                        clearTimeout(pending.sendTimeout);
                        pending.setSendTime(0);
                        PENDING_PAID_REACTIONS.delete(key);
                        if (abortController.signal.reason !== PENDING_PAID_REACTION_SENT_ABORT_REASON) {
                            setReservedStars((reservedStars) => reservedStars - pending.count());
                        }
                        rootScope.dispatchEventSingle('messages_reactions', [{
                                message: this.getMessageByPeer(options.message.peerId, options.message.mid),
                                changedResults: [],
                                removedResults: []
                            }]);
                    });
                    PENDING_PAID_REACTIONS.set(key, pending = {
                        count,
                        setCount,
                        sendTime,
                        setSendTime,
                        sendTimeout: 0,
                        abortController
                    });
                }
                else {
                    clearTimeout(pending.sendTimeout);
                }
                pending.setCount((_count) => _count + count);
                pending.setSendTime(Date.now() + SEND_PAID_WITH_STARS_DELAY);
                pending.sendTimeout = window.setTimeout(() => {
                    const count = pending.count();
                    pending.abortController.abort(PENDING_PAID_REACTION_SENT_ABORT_REASON);
                    this.managers.appReactionsManager.sendReaction(Object.assign(Object.assign({}, options), { count }));
                }, SEND_PAID_WITH_STARS_DELAY);
                setReservedStars((reservedStars) => reservedStars + count);
                if (!hadPending) {
                    showUndoablePaidTooltip(Object.assign({ titleCount: pending.count, subtitleCount: pending.count, sendTime: pending.sendTime, onUndo: () => void pending.abortController.abort() }, paidReactionLangKeys));
                }
            }
            const messageReactions = yield this.managers.appReactionsManager.sendReaction(Object.assign(Object.assign({}, options), { count: isPaidReaction ? 0 : count, onlyReturn: isPaidReaction }));
            if (isPaidReaction) {
                const { message } = options;
                message.reactions = messageReactions;
                rootScope.dispatchEventSingle('messages_reactions', [{
                        message: message,
                        changedResults: [messageReactions.results[0]],
                        removedResults: []
                    }]);
            }
        });
    }
    updateStarsAmount(starsAmount) {
        var _a;
        this.starsAmount = starsAmount;
        this.input.setStarsAmount(starsAmount);
        (_a = getCurrentNewMediaPopup()) === null || _a === void 0 ? void 0 : _a.setStarsAmount(starsAmount);
    }
    getAutoDeletePeriod() {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                const dialog = yield this.managers.dialogsStorage.getDialogOnly(this.peerId);
                if (dialog)
                    return {
                        cached: true,
                        result: Promise.resolve(dialog.ttl_period)
                    };
                const fullPeer = this.peerId.isUser() ?
                    yield this.managers.acknowledged.appProfileManager.getProfile(this.peerId.toUserId()) :
                    yield this.managers.acknowledged.appProfileManager.getChatFull(this.peerId.toChatId());
                return {
                    cached: fullPeer.cached,
                    result: fullPeer.result.then((fullPeer) => {
                        return 'ttl_period' in fullPeer ? fullPeer.ttl_period : undefined;
                    })
                };
            }
            catch (_a) {
                return {
                    cached: true,
                    result: Promise.resolve(0)
                };
            }
        });
    }
    openAutoDeleteMessagesCustomTimePopup() {
        return __awaiter(this, void 0, void 0, function* () {
            const { popup: { default: AutoDeleteMessagesCustomTimePopup }, autoDeletePeriod } = yield namedPromises({
                popup: import('../sidebarLeft/tabs/autoDeleteMessages/customTimePopup'),
                autoDeletePeriod: this.getAutoDeletePeriod().then(ackedResult => ackedResult.result)
            });
            new AutoDeleteMessagesCustomTimePopup({
                HotReloadGuard: SolidJSHotReloadGuardProvider,
                descriptionLangKey: this.isBroadcast ? 'AutoDeleteMessages.InfoChannel' : 'AutoDeleteMessages.InfoChat',
                period: autoDeletePeriod,
                onFinish: (period) => {
                    this.managers.appPrivacyManager.setAutoDeletePeriodFor(this.peerId, period);
                }
            }).show();
        });
    }
    toggleChatIfMedium() {
        if (mediaSizes.activeScreen === ScreenSize.medium && document.body.classList.contains(LEFT_COLUMN_ACTIVE_CLASSNAME)) {
            this.appImManager.setPeer({ peerId: this.peerId });
            return true;
        }
        return false;
    }
    pop() {
        if (this.toggleChatIfMedium())
            return;
        const isFirstChat = this.appImManager.chats.indexOf(this) === 0;
        appNavigationController.back(isFirstChat ? 'im' : 'chat');
    }
    /**
     * returns false if this is the only chat
     */
    popIfMoreThanOne() {
        if (this.toggleChatIfMedium())
            return true;
        const isFirstChat = this.appImManager.chats.indexOf(this) === 0;
        if (isFirstChat)
            return false;
        appNavigationController.back('chat');
        return true;
    }
}
