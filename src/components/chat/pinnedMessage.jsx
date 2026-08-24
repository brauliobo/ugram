var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import PopupPinMessage from '@components/popups/unpinMessage';
import PinnedMessageBorder from '@components/chat/pinnedMessageBorder';
import { wrapReplyDivAndCaption } from '@components/chat/replyContainer';
import rootScope from '@lib/rootScope';
import ListenerSetter from '@helpers/listenerSetter';
import { getHeavyAnimationPromise } from '@hooks/useHeavyAnimationCheck';
import { i18n, I18n } from '@lib/langPack';
import cancelEvent from '@helpers/dom/cancelEvent';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import handleScrollSideEvent from '@helpers/dom/handleScrollSideEvent';
import debounce from '@helpers/schedulers/debounce';
import throttle from '@helpers/schedulers/throttle';
import { logger } from '@lib/logger';
import PopupElement from '@components/popups';
import { AnimatedSuper } from '@components/animatedSuper';
import { AnimatedCounter } from '@components/animatedCounter';
import { isMessageSensitive } from '@appManagers/utils/messages/isMessageRestricted';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import ButtonIcon from '@components/buttonIcon';
import { getMiddleware } from '@helpers/middleware';
import { getKeyboardButtonHandler } from '@components/wrappers/keyboardButton';
import getTextWidth from '@helpers/canvas/getTextWidth';
import { FontFullBold } from '@config/font';
import TopbarPlate, { createTopbarPlate } from '@components/chat/topbarPlate';
import { createSignal } from 'solid-js';
import classNames from '@helpers/string/classNames';
import getWebPageActionOnClick from '@components/chat/getWebPageActionOnClick';
/**
 * Top-level body component so solid-refresh can swap it on HMR. All
 * inputs are stable DOM elements / callbacks owned by the factory's
 * closure — the closure (signals, listeners, pin-list state) is
 * preserved across reloads because the factory isn't re-invoked.
 */
function PinnedMessagePlateBody(props) {
    return (<>
      {props.menu}
      <TopbarPlate.Body class="hover-primary-effect" onClick={props.onFollow}>
        {props.border}
        <TopbarPlate.Content>
          {props.mediaContainer}
          <TopbarPlate.Title>
            {i18n('PinnedMessage')}
            {' '}
            {props.counterContainer}
          </TopbarPlate.Title>
          <TopbarPlate.Subtitle>
            {props.subtitleContainer}
          </TopbarPlate.Subtitle>
        </TopbarPlate.Content>
      </TopbarPlate.Body>
      {props.actionContainer}
    </>);
}
const LOAD_COUNT = 50;
const LOAD_OFFSET = 5;
export default function createChatPinnedMessage(topbar, chat, managers) {
    const log = logger('PM');
    const debug = true;
    // Imperative animation pieces — kept as-is per refactor scope; only refs are
    // threaded through JSX below.
    const animatedSubtitle = new AnimatedSuper();
    const animatedMedia = new AnimatedSuper();
    animatedMedia.container.classList.add('pinned-message-media-container');
    const animatedCounter = new AnimatedCounter({ reverse: true });
    const pinnedMessageBorder = new PinnedMessageBorder();
    let wasPinnedIndex = 0;
    let wasPinnedMediaIndex = 0;
    let customButtonMiddleware;
    // Listeners — top-level for the lifetime of this plate, plus a transient
    // one for the wait-for-bottom-scroll flow.
    const listenerSetter = new ListenerSetter();
    let scrollDownListenerSetter;
    // State (closure vars — were class fields).
    let mids = [];
    let offsetIndex = 0;
    let count = 0;
    let pinnedIndex = -1;
    let pinnedMid = 0;
    let pinnedMaxMid = 0;
    let loadedTop = false;
    let loadedBottom = false;
    let waitForScrollBottom = false;
    let getCurrentIndexPromise;
    let loading = false;
    let userHidden = false;
    let locked = false;
    const isStatic = !chat.isPinnedMessagesNeeded();
    // Captured from inside the plate's render fn — drives `hide` class.
    let plateSetHidden;
    // True when `prepareInitial` has populated state/content but the visual
    // reveal is deferred until `revealPrepared` is called — so the plate
    // flips visible in the same paint frame as bubbles mount.
    let prepared = false;
    // Reactive flags applied to the plate root via `createTopbarPlate({class})`
    // so we don't mutate `plate.container.classList` from imperative paths.
    const [isMedia, setIsMedia] = createSignal(false);
    const [isMany, setIsMany] = createSignal(false);
    const [hasCustomActionButton, setHasCustomActionButton] = createSignal(false);
    // ────────────────────────────────────────────────────────────────────────
    // DOM bits that live as siblings of the Body inside the plate root.
    // ────────────────────────────────────────────────────────────────────────
    const menu = ButtonMenuToggle({
        direction: 'bottom-right',
        buttons: [{
                icon: 'pinlist',
                text: 'PinnedMessages',
                onClick: () => {
                    topbar.openPinned(true);
                },
                verify: () => true
            }, {
                icon: 'unpin',
                text: 'UnpinMessage',
                onClick: () => {
                    PopupElement.createPopup(PopupPinMessage, chat.peerId, pinnedMid, true);
                },
                verify: () => managers.appPeersManager.canPinMessage(chat.peerId)
            }, {
                icon: 'eyecross_outline',
                text: 'Popup.Unpin.HideTitle',
                onClick: () => {
                    PopupElement.createPopup(PopupPinMessage, chat.peerId, 0, true);
                },
                verify: () => __awaiter(this, void 0, void 0, function* () { return !(yield managers.appPeersManager.canPinMessage(chat.peerId)); })
            }],
        listenerSetter,
        icon: 'pin'
    });
    menu.classList.add('pinned-message-menu');
    const btnUnpin = ButtonIcon('close pinned-message-unpin');
    attachClickEvent(btnUnpin, (e) => __awaiter(this, void 0, void 0, function* () {
        cancelEvent(e);
        const canPin = yield managers.appPeersManager.canPinMessage(chat.peerId);
        PopupElement.createPopup(PopupPinMessage, chat.peerId, canPin ? pinnedMid : 0, true);
    }), { listenerSetter });
    const actionContainer = document.createElement('div');
    actionContainer.classList.add('pinned-message-action');
    actionContainer.append(btnUnpin);
    // ────────────────────────────────────────────────────────────────────────
    // Plate
    // ────────────────────────────────────────────────────────────────────────
    const plate = createTopbarPlate({
        modifier: 'message',
        height: 48,
        initiallyHidden: true,
        class: () => classNames(isMedia() && 'is-media', isMany() && 'is-many', hasCustomActionButton() && 'has-custom-action-button'),
        onVisibilityChange: () => topbar.setFloating(),
        render: ({ setHidden }) => {
            plateSetHidden = setHidden;
            return (<PinnedMessagePlateBody menu={menu} actionContainer={actionContainer} border={pinnedMessageBorder.render(1, 0)} mediaContainer={animatedMedia.container} subtitleContainer={animatedSubtitle.container} counterContainer={animatedCounter.container} onFollow={() => followPinnedMessage(pinnedMid)}/>);
        }
    });
    // ────────────────────────────────────────────────────────────────────────
    // rootScope listeners
    // ────────────────────────────────────────────────────────────────────────
    listenerSetter.add(rootScope)('peer_pinned_messages', ({ peerId }) => {
        if (peerId !== chat.peerId)
            return;
        if (userHidden) {
            userHidden = false;
            plateSetHidden(false);
        }
        // Anchor the post-update display at the pin the user was looking at
        // — `setCorrectIndex(0)` would derive the new pin from whatever bubble
        // is at the viewport bottom, and after following a mid-list pin the
        // bottom-visible bubble usually has a mid greater than every remaining
        // pin, so the plate would snap to the newest pin (mids[0]) regardless
        // of where the user was browsing.
        const anchorMid = pinnedMid;
        loadedTop = loadedBottom = false;
        pinnedIndex = -1;
        pinnedMid = 0;
        count = 0;
        mids = [];
        offsetIndex = 0;
        pinnedMaxMid = 0;
        if (anchorMid) {
            // Fetch around the anchor so the new mids window contains its
            // neighbours, then re-position at the anchor. If still pinned,
            // testMid finds it exactly; if unpinned, it falls onto the
            // next-older pin (the one now occupying the same slot).
            const promise = getCurrentIndexPromise !== null && getCurrentIndexPromise !== void 0 ? getCurrentIndexPromise : (getCurrentIndexPromise = getCurrentIndex(anchorMid, false));
            promise.then(() => {
                if (count)
                    testMid(anchorMid);
            });
        }
        else {
            setCorrectIndex(0);
        }
    });
    listenerSetter.add(rootScope)('peer_pinned_hidden', ({ peerId }) => {
        if (peerId !== chat.peerId)
            return;
        userHidden = true;
        plateSetHidden(true);
    });
    // ────────────────────────────────────────────────────────────────────────
    // Implementation
    // ────────────────────────────────────────────────────────────────────────
    const setPinnedMessageDebounced = debounce(() => _setPinnedMessage(), 100, true, true);
    function setCorrectIndex(lastScrollDirection) {
        const bound = log.bindPrefix('setCorrectIndex');
        if (isStatic) {
            debug && bound('not needed, static');
        }
        if (locked || userHidden) {
            debug && bound('not needed 1');
            return;
        }
        if ((loadedBottom || loadedTop) && !count) {
            debug && bound('not needed 2');
            return;
        }
        const el = chat.bubbles.getBubbleByPoint('bottom');
        if (!el) {
            debug && bound('no element');
            return;
        }
        const mid = el.dataset.mid;
        debug && bound('direction', lastScrollDirection, 'mid', mid);
        if (mid !== undefined) {
            testMid(+mid, lastScrollDirection);
        }
    }
    const setCorrectIndexThrottled = throttle(setCorrectIndex, 100, false);
    function testMid(mid, lastScrollDirection) {
        if (isStatic)
            return;
        if (userHidden)
            return;
        let currentIndex = mids.findIndex((_mid) => _mid <= mid);
        if (currentIndex !== -1 && !isNeededMore(currentIndex)) {
            currentIndex += offsetIndex;
        }
        else if (loadedTop && mid < mids[mids.length - 1]) {
            currentIndex = mids.length - 1 + offsetIndex;
        }
        else {
            return getCurrentIndexPromise !== null && getCurrentIndexPromise !== void 0 ? getCurrentIndexPromise : (getCurrentIndexPromise = getCurrentIndex(mid, lastScrollDirection !== undefined));
        }
        const newPinnedMid = mids.find((_mid) => _mid <= mid) || mids[mids.length - 1];
        // Also detect pin-mid drift at the same numeric index — e.g. a new pin
        // pushed the previous "newest" down, so `pinnedIndex=0` still matches
        // but the actual pin at that slot is different. Without this check
        // the plate would keep rendering the stale hint after the server data
        // resolves.
        const changed = pinnedIndex !== currentIndex || pinnedMid !== newPinnedMid;
        if (changed) {
            if (waitForScrollBottom && lastScrollDirection !== undefined) {
                if (pinnedIndex === 0 || pinnedIndex > currentIndex) { // если не скроллил вниз и пытается поставить нижний пиннед - выйти
                    return;
                }
            }
            pinnedIndex = currentIndex;
            pinnedMid = newPinnedMid;
            return setPinnedMessageDebounced();
        }
    }
    function isNeededMore(currentIndex) {
        return (count > LOAD_COUNT &&
            ((!loadedBottom && currentIndex <= LOAD_OFFSET) ||
                (!loadedTop && (count - 1 - currentIndex) <= LOAD_OFFSET)));
    }
    function getCurrentIndex(mid_1) {
        return __awaiter(this, arguments, void 0, function* (mid, correctAfter = true) {
            if (loading)
                return;
            loading = true;
            try {
                const bound = debug ? log.bindPrefix('getCurrentIndex') : undefined;
                bound && bound('start', mid, correctAfter);
                let gotRest = false;
                const promises = [
                    managers.appMessagesManager.getHistory({
                        peerId: chat.peerId,
                        inputFilter: { _: 'inputMessagesFilterPinned' },
                        offsetId: mid,
                        limit: LOAD_COUNT,
                        backLimit: LOAD_COUNT,
                        threadId: chat.threadId,
                        needRealOffsetIdOffset: true
                    }).then((r) => {
                        gotRest = true;
                        return r;
                    })
                ];
                if (!pinnedMaxMid) {
                    const promise = managers.appMessagesManager.getPinnedMessage(chat.peerId, chat.threadId).then((p) => {
                        if (!p.maxId)
                            return;
                        pinnedMaxMid = p.maxId;
                        if (!gotRest && correctAfter) {
                            mids = [pinnedMaxMid];
                            count = p.count;
                            pinnedIndex = 0;
                            pinnedMid = mids[0];
                            setPinnedMessageDebounced();
                        }
                    });
                    promises.push(promise);
                }
                const result = (yield Promise.all(promises))[0];
                const history = result.history;
                let backLimited = history.findIndex((_mid) => _mid <= mid);
                if (backLimited === -1) {
                    backLimited = history.length;
                }
                offsetIndex = Math.max(0, result.offsetIdOffset) ? result.offsetIdOffset - backLimited : 0;
                const oldCount = count;
                const oldPinnedMid = pinnedMid;
                mids = history.slice();
                count = result.count;
                if (!count) {
                    plateSetHidden(true);
                }
                loadedTop = (offsetIndex + mids.length) === count;
                loadedBottom = !offsetIndex;
                bound && bound('result', mid, result, backLimited, offsetIndex, loadedTop, loadedBottom);
                // If `prepareInitial` seeded a stale hint (e.g. count=1 from
                // `fullPeer.pinned_msg_id` while the real pinned count is 2, or a
                // new pin was added that shifted what mids[0] is), the upcoming
                // `setCorrectIndex` → `testMid` may not fully reconcile in one
                // task: it sees the same numeric `pinnedIndex` and skips. Reconcile
                // `pinnedMid` against the fresh window here so the sync first
                // `_setPinnedMessage` already paints with the right pin.
                const reconciledMid = mids[pinnedIndex - offsetIndex];
                if (oldCount !== count || (reconciledMid && oldPinnedMid !== reconciledMid)) {
                    if (reconciledMid)
                        pinnedMid = reconciledMid;
                    setPinnedMessageDebounced();
                }
            }
            catch (err) {
                log.error('getCurrentIndex error', err);
            }
            loading = false;
            if (locked) {
                testMid(mid);
            }
            else if (correctAfter) {
                setCorrectIndex(0);
            }
            getCurrentIndexPromise = undefined;
        });
    }
    function setScrollDownListener() {
        waitForScrollBottom = true;
        if (!scrollDownListenerSetter) {
            scrollDownListenerSetter = new ListenerSetter();
            handleScrollSideEvent(chat.bubbles.scrollable.container, 'bottom', () => {
                unsetScrollDownListener();
            }, scrollDownListenerSetter);
        }
    }
    function unsetScrollDownListener(refreshPosition = true) {
        waitForScrollBottom = false;
        if (scrollDownListenerSetter) {
            scrollDownListenerSetter.removeAll();
            scrollDownListenerSetter = undefined;
        }
        if (refreshPosition) {
            setCorrectIndex(0);
        }
    }
    function handleFollowingPinnedMessage() {
        return __awaiter(this, void 0, void 0, function* () {
            locked = true;
            debug && log('handleFollowingPinnedMessage');
            try {
                setScrollDownListener();
                const setPeerPromise = chat.setPeerPromise;
                if (setPeerPromise instanceof Promise) {
                    yield setPeerPromise;
                }
                yield getHeavyAnimationPromise();
                getCurrentIndexPromise && (yield getCurrentIndexPromise);
                debug && log('handleFollowingPinnedMessage: unlock');
                locked = false;
            }
            catch (err) {
                log.error('handleFollowingPinnedMessage error:', err);
                locked = false;
                waitForScrollBottom = false;
                setCorrectIndex(0);
            }
        });
    }
    function followPinnedMessage(mid) {
        const message = chat.getMessage(mid);
        if (!message) {
            return;
        }
        chat.setMessageId({ lastMsgId: mid });
        (chat.setPeerPromise || Promise.resolve()).then(() => {
            handleFollowingPinnedMessage();
            testMid(pinnedIndex >= (count - 1) ? pinnedMaxMid : mid - 1);
        });
    }
    function _setPinnedMessage() {
        return __awaiter(this, arguments, void 0, function* (skipReveal = false) {
            if (count) {
                const message = chat.getMessage(pinnedMid);
                const isLast = pinnedIndex === 0;
                animatedCounter.container.classList.toggle('is-last', isLast);
                if (!isLast) {
                    animatedCounter.setCount(count - pinnedIndex);
                }
                const fromTop = pinnedIndex > wasPinnedIndex;
                debug && log('setPinnedMessage: fromTop', fromTop, pinnedIndex, wasPinnedIndex);
                const writeTo = animatedSubtitle.getRow(pinnedIndex);
                const writeMediaTo = animatedMedia.getRow(pinnedIndex);
                writeMediaTo.classList.add('pinned-message-media');
                const loadPromises = [];
                const isMediaSet = yield wrapReplyDivAndCaption({
                    titleEl: null,
                    subtitleEl: writeTo,
                    message,
                    mediaEl: writeMediaTo,
                    loadPromises,
                    animationGroup: chat.animationGroup,
                    isSensitive: chat.isSensitive || isMessageSensitive(message),
                    textColor: 'primary-text-color',
                    canTranslate: !message.pFlags.out,
                    middleware: animatedSubtitle.getRow(pinnedIndex).middlewareHelper.get()
                });
                yield Promise.all(loadPromises);
                setIsMedia(isMediaSet);
                // Flip the plate visible only after content (text + media) is in
                // the DOM — otherwise the user sees an empty plate for a paint
                // frame while wrapReplyDivAndCaption is still resolving.
                if (!skipReveal) {
                    plateSetHidden(false);
                }
                animatedSubtitle.animate(pinnedIndex, wasPinnedIndex);
                if (isMediaSet) {
                    animatedMedia.animate(pinnedIndex, wasPinnedMediaIndex);
                    wasPinnedMediaIndex = pinnedIndex;
                }
                else {
                    animatedMedia.clearRows();
                }
                pinnedMessageBorder.render(count, count - pinnedIndex - 1);
                wasPinnedIndex = pinnedIndex;
                plate.container.dataset.mid = '' + message.mid;
                updateActionButton(message);
            }
            else {
                plateSetHidden(true);
                wasPinnedIndex = 0;
                updateActionButton();
            }
            setIsMany(count > 1);
        });
    }
    function getSingleInlineButton(message) {
        const replyMarkup = message === null || message === void 0 ? void 0 : message.reply_markup;
        if ((replyMarkup === null || replyMarkup === void 0 ? void 0 : replyMarkup._) !== 'replyInlineMarkup')
            return;
        const rows = replyMarkup.rows;
        if (rows.length !== 1 || rows[0].buttons.length !== 1)
            return;
        const button = rows[0].buttons[0];
        return button.text ? button : undefined;
    }
    function updateActionButton(message) {
        const oldBtn = actionContainer.querySelector('.pinned-container-action-button:not(.is-leaving)');
        const oldMiddleware = customButtonMiddleware;
        customButtonMiddleware = undefined;
        let newBtn;
        let buttonText;
        // Join-call button: when the pinned message is a `telegram_call` web-page
        // preview, reuse the exact onclick the bubble web-page renderer attaches
        // (wrapUrl → internal-link dispatch), gated to that single type so no other
        // preview type produces an action here. Labelled `PinnedJoinCall`.
        const media = message === null || message === void 0 ? void 0 : message.media;
        const webPage = (media === null || media === void 0 ? void 0 : media._) === 'messageMediaWebPage' ? media.webpage : undefined;
        const onCallClick = webPage && getWebPageActionOnClick(webPage, ['telegram_call']);
        if (onCallClick) {
            buttonText = I18n.format('PinnedJoinCall', true);
            newBtn = createCustomActionButton({
                text: i18n('PinnedJoinCall'),
                onClick: onCallClick
            });
        }
        else {
            const button = getSingleInlineButton(message);
            if (button) {
                const middleware = getMiddleware();
                const handler = getKeyboardButtonHandler({
                    button,
                    chat,
                    message,
                    wrapOptions: {
                        middleware: middleware.get(),
                        textColor: 'white'
                    }
                });
                if (handler) {
                    buttonText = button.text;
                    newBtn = createCustomActionButton({
                        text: handler.text,
                        onClick: handler.onClick,
                        as: handler.as
                    });
                    handler.refCallbacks.forEach((cb) => cb(newBtn));
                    customButtonMiddleware = middleware;
                }
                else {
                    middleware.destroy();
                }
            }
        }
        if (newBtn) {
            actionContainer.append(newBtn);
            // Measure the actual button width: text + horizontal padding (1rem each side = 32px),
            // capped at the button's max-width (10rem = 160px). Add a small gap so the wrapper
            // text doesn't run flush against the button.
            const BUTTON_PADDING_X = 32;
            const BUTTON_MAX_WIDTH = 160;
            const TEXT_TO_BUTTON_GAP = 8;
            const textWidth = getTextWidth(buttonText, FontFullBold);
            const buttonWidth = Math.min(Math.ceil(textWidth) + BUTTON_PADDING_X, BUTTON_MAX_WIDTH) - 48;
            plate.container.style.setProperty('--action-button-width', `${buttonWidth + TEXT_TO_BUTTON_GAP}px`);
        }
        setHasCustomActionButton(!!newBtn);
        if (oldBtn) {
            oldBtn.classList.add('is-leaving');
            setTimeout(() => {
                oldBtn.remove();
                oldMiddleware === null || oldMiddleware === void 0 ? void 0 : oldMiddleware.destroy();
            }, 200);
        }
    }
    /**
     * Build the cross-fading action button. The TopbarPlate.ActionButton primitive
     * is intentionally JSX-only; here we need an imperative one because the swap
     * (old.is-leaving + remove after 200ms) is driven from `updateActionButton`.
     */
    function createCustomActionButton(opts) {
        const btn = document.createElement(opts.as || 'button');
        btn.classList.add('pinned-container-action-button', 'pinned-message-action-button', 'text-overflow-no-wrap');
        if (typeof opts.text === 'string') {
            btn.textContent = opts.text;
        }
        else {
            btn.append(opts.text);
        }
        if (opts.onClick) {
            attachClickEvent(btn, opts.onClick, { listenerSetter });
        }
        return btn;
    }
    // ────────────────────────────────────────────────────────────────────────
    // Controller
    // ────────────────────────────────────────────────────────────────────────
    const controller = {
        container: plate.container,
        height: plate.height,
        hidden: plate.hidden,
        setHidden: plate.setHidden,
        isVisible: plate.isVisible,
        isUserHidden: () => userHidden,
        setUserHidden: (v) => {
            userHidden = v;
            if (v)
                plateSetHidden(true);
            else if (count > 0)
                plateSetHidden(false);
        },
        isLocked: () => locked,
        testMid,
        setCorrectIndex,
        setCorrectIndexThrottled,
        handleFollowingPinnedMessage,
        unsetScrollDownListener,
        setStaticMessage: (mid) => {
            pinnedMid = mid;
            count = 1;
            pinnedIndex = 0;
            _setPinnedMessage();
        },
        get pinnedMessages() {
            return pinnedMid ? { mid: pinnedMid, index: pinnedIndex, count } : undefined;
        },
        prepareInitial: (_a) => __awaiter(this, [_a], void 0, function* ({ mid, index, count: hintCount }) {
            if (userHidden || !mid || pinnedMid === mid)
                return;
            if (!chat.getMessage(mid))
                return;
            pinnedMid = mid;
            pinnedIndex = index !== null && index !== void 0 ? index : 0;
            count = Math.max(hintCount !== null && hintCount !== void 0 ? hintCount : 1, pinnedIndex + 1);
            yield _setPinnedMessage(true);
            prepared = true;
        }),
        revealPrepared: () => {
            if (!prepared)
                return;
            prepared = false;
            plateSetHidden(false);
        },
        destroy: () => {
            animatedMedia.destroy();
            animatedSubtitle.destroy();
            animatedCounter.destroy();
            customButtonMiddleware === null || customButtonMiddleware === void 0 ? void 0 : customButtonMiddleware.destroy();
            customButtonMiddleware = undefined;
            listenerSetter.removeAll();
            unsetScrollDownListener(false);
            plate.destroy();
        }
    };
    return controller;
}
