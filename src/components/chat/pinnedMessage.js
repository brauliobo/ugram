import PopupPinMessage from '@components/popups/unpinMessage';
import PinnedMessageBorder from '@components/chat/pinnedMessageBorder';
import {wrapReplyDivAndCaption} from '@components/chat/replyContainer';
import ListenerSetter from '@helpers/listenerSetter';
import {getHeavyAnimationPromise} from '@hooks/useHeavyAnimationCheck';
import {i18n, I18n} from '@lib/langPack';
import cancelEvent from '@helpers/dom/cancelEvent';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import handleScrollSideEvent from '@helpers/dom/handleScrollSideEvent';
import debounce from '@helpers/schedulers/debounce';
import throttle from '@helpers/schedulers/throttle';
import {logger} from '@lib/logger';
import PopupElement from '@components/popups';
import {AnimatedSuper} from '@components/animatedSuper';
import {AnimatedCounter} from '@components/animatedCounter';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import ButtonIcon from '@components/buttonIcon';
import {getMiddleware} from '@helpers/middleware';
import {getKeyboardButtonHandler} from '@components/wrappers/keyboardButton';
import getTextWidth from '@helpers/canvas/getTextWidth';
import {FontFullBold} from '@config/font';
import TopbarPlate, {createTopbarPlate} from '@components/chat/topbarPlate';
import getWebPageActionOnClick from '@components/chat/getWebPageActionOnClick';
import {translatesMessage} from '@components/chat/chatType';
import backend, {BACKEND_EVENTS} from '@backend';
import {KeyboardMarkupKind, MediaKind, SearchFilterKind} from '@backend/model';
function createPinnedMessagePlateBody({menu, border, mediaContainer, subtitleContainer, counterContainer, actionContainer, onFollow}) {
    const fragment = document.createDocumentFragment();
    fragment.append(menu);
    const body = TopbarPlate.Body({modifier: 'message', class: 'hover-primary-effect', onClick: onFollow});
    body.append(border);
    const content = TopbarPlate.Content({modifier: 'message'});
    content.append(mediaContainer);
    const title = TopbarPlate.Title({modifier: 'message'});
    title.append(i18n('PinnedMessage'), document.createTextNode(' '), counterContainer);
    const subtitle = TopbarPlate.Subtitle({modifier: 'message'});
    subtitle.append(subtitleContainer);
    content.append(title, subtitle);
    body.append(content);
    fragment.append(body, actionContainer);
    return fragment;
}
const LOAD_COUNT = 50;
const LOAD_OFFSET = 5;
export default function createChatPinnedMessage(topbar, chat) {
    const log = logger('PM');
    const debug = true;
    // Imperative animation pieces — kept as-is per refactor scope; only refs are
    // threaded through JSX below.
    const animatedSubtitle = new AnimatedSuper();
    const animatedMedia = new AnimatedSuper();
    animatedMedia.container.classList.add('pinned-message-media-container');
    const animatedCounter = new AnimatedCounter({reverse: true});
    const pinnedMessageBorder = new PinnedMessageBorder();
    let wasPinnedIndex = 0;
    let wasPinnedMediaIndex = 0;
    let customButtonMiddleware;
    let currentActionButtonKey;
    let renderSeq = 0;
    let destroyed = false;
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
    let isMedia = false;
    let isMany = false;
    let hasCustomActionButton = false;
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
                verify: async() => backend.model.peer.canPinMessage(await backend.peers.get(chat.peerId))
            }, {
                icon: 'eyecross_outline',
                text: 'Popup.Unpin.HideTitle',
                onClick: () => {
                    PopupElement.createPopup(PopupPinMessage, chat.peerId, 0, true);
                },
                verify: async() => !backend.model.peer.canPinMessage(await backend.peers.get(chat.peerId))
            }],
        listenerSetter,
        icon: 'pin'
    });
    menu.classList.add('pinned-message-menu');
    const btnUnpin = ButtonIcon('close pinned-message-unpin');
    attachClickEvent(btnUnpin, async(e) => {
        cancelEvent(e);
        const canPin = backend.model.peer.canPinMessage(await backend.peers.get(chat.peerId));
        PopupElement.createPopup(PopupPinMessage, chat.peerId, canPin ? pinnedMid : 0, true);
    }, {listenerSetter});
    const actionContainer = document.createElement('div');
    actionContainer.classList.add('pinned-message-action');
    actionContainer.append(btnUnpin);
    // ────────────────────────────────────────────────────────────────────────
    // Plate
    // ────────────────────────────────────────────────────────────────────────
    const updatePlateClasses = () => {
        plate.container.classList.toggle('is-media', isMedia);
        plate.container.classList.toggle('is-many', isMany);
        plate.container.classList.toggle('has-custom-action-button', hasCustomActionButton);
    };
    const plate = createTopbarPlate({
        modifier: 'message',
        height: 48,
        initiallyHidden: true,
        onVisibilityChange: () => topbar.setFloating(),
        render: ({setHidden}) => {
            plateSetHidden = setHidden;
            return createPinnedMessagePlateBody({
                menu,
                actionContainer,
                border: pinnedMessageBorder.render(1, 0),
                mediaContainer: animatedMedia.container,
                subtitleContainer: animatedSubtitle.container,
                counterContainer: animatedCounter.container,
                onFollow: () => followPinnedMessage(pinnedMid)
            });
        }
    });
    updatePlateClasses();
    // ────────────────────────────────────────────────────────────────────────
    // rootScope listeners
    // ────────────────────────────────────────────────────────────────────────
    function triggerPinnedRefresh(anchorMid) {
        loadedTop = loadedBottom = false;
        pinnedMaxMid = 0;
        if(anchorMid) {
            const promise = getCurrentIndexPromise = getCurrentIndex(anchorMid, false);
            promise.then(() => {
                if(count)
                    testMid(anchorMid);
            });
            return;
        }
        const el = chat.bubbles.getBubbleByPoint('bottom');
        const bottomMid = el?.dataset?.mid !== undefined ? +el.dataset.mid : 0;
        getCurrentIndexPromise = getCurrentIndex(bottomMid, true);
    }
    let pendingPinnedRefreshAnchor;
    let hasPendingPinnedRefresh = false;
    listenerSetter.own(backend.events.on(BACKEND_EVENTS.PEER_PINNED_MESSAGES, ({peerId}) => {
        if(peerId !== chat.peerId)
            return;
        if(userHidden) {
            userHidden = false;
        }
        const anchorMid = pinnedMid;
        if(loading) {
            hasPendingPinnedRefresh = true;
            pendingPinnedRefreshAnchor = anchorMid;
            return;
        }
        triggerPinnedRefresh(anchorMid);
    }));
    listenerSetter.own(backend.events.on(BACKEND_EVENTS.PEER_PINNED_HIDDEN, ({peerId}) => {
        if(peerId !== chat.peerId)
            return;
        userHidden = true;
        plateSetHidden(true);
    }));
    // ────────────────────────────────────────────────────────────────────────
    // Implementation
    // ────────────────────────────────────────────────────────────────────────
    const setPinnedMessageDebounced = debounce(() => _setPinnedMessage(), 100, true, true);
    function setCorrectIndex(lastScrollDirection, bottomBubble) {
        const bound = log.bindPrefix('setCorrectIndex');
        if(isStatic) {
            debug && bound('not needed, static');
        }
        if(locked || userHidden) {
            debug && bound('not needed 1');
            return;
        }
        if((loadedBottom || loadedTop) && !count) {
            debug && bound('not needed 2');
            return;
        }
        const el = bottomBubble ?? chat.bubbles.getBubbleByPoint('bottom');
        if(!el) {
            debug && bound('no element');
            return;
        }
        const mid = el.dataset.mid;
        debug && bound('direction', lastScrollDirection, 'mid', mid);
        if(mid !== undefined) {
            testMid(+mid, lastScrollDirection);
        }
    }
    const setCorrectIndexThrottled = throttle(setCorrectIndex, 100, false);
    function testMid(mid, lastScrollDirection) {
        if(isStatic)
            return;
        if(userHidden)
            return;
        if(loadedTop && loadedBottom && !count)
            return;
        let currentIndex = mids.findIndex((_mid) => _mid <= mid);
        if(currentIndex !== -1 && !isNeededMore(currentIndex)) {
            currentIndex += offsetIndex;
        }
        else if(loadedTop && mid < mids[mids.length - 1]) {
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
        if(changed) {
            if(waitForScrollBottom && lastScrollDirection !== undefined) {
                if(pinnedIndex === 0 || pinnedIndex > currentIndex) { // если не скроллил вниз и пытается поставить нижний пиннед - выйти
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
    async function getCurrentIndex(mid, correctAfter = true) {
        if(destroyed || loading)
            return;
        loading = true;
        try {
            const bound = debug ? log.bindPrefix('getCurrentIndex') : undefined;
            bound && bound('start', mid, correctAfter);
            let gotRest = false;
            const promises = [
                backend.messages.getHistory({
                    peerId: chat.peerId,
                    filter: backend.model.input.searchFilter(SearchFilterKind.PINNED),
                    aroundId: mid,
                    limit: LOAD_COUNT * 2,
                    threadId: chat.threadId,
                    needRealOffsetIdOffset: true
                }).then((r) => {
                    gotRest = true;
                    return r;
                })
            ];
            if(!pinnedMaxMid) {
                const promise = backend.messages.getPinned(chat.peerId, chat.threadId).then((p) => {
                    if(destroyed || !p.maxId)
                        return;
                    pinnedMaxMid = p.maxId;
                    if(!gotRest && correctAfter) {
                        mids = [pinnedMaxMid];
                        count = p.count;
                        pinnedIndex = 0;
                        pinnedMid = mids[0];
                        setPinnedMessageDebounced();
                    }
                });
                promises.push(promise);
            }
            const result = (await Promise.all(promises))[0];
            if(destroyed)
                return;
            const history = result.history;
            let backLimited = history.findIndex((_mid) => _mid <= mid);
            if(backLimited === -1) {
                backLimited = history.length;
            }
            offsetIndex = Math.max(0, result.offsetIdOffset) ? result.offsetIdOffset - backLimited : 0;
            const oldCount = count;
            const oldPinnedMid = pinnedMid;
            mids = history.slice();
            count = result.count;
            if(!count) {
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
            if(oldCount !== count || (reconciledMid && oldPinnedMid !== reconciledMid) || (count && plate.hidden() && !userHidden && !prepared)) {
                if(reconciledMid)
                    pinnedMid = reconciledMid;
                setPinnedMessageDebounced();
            }
        }
        catch(err) {
            log.error('getCurrentIndex error', err);
        }
        loading = false;
        getCurrentIndexPromise = undefined;
        if(destroyed) {
            return;
        }
        if(hasPendingPinnedRefresh) {
            const nextAnchor = pendingPinnedRefreshAnchor;
            hasPendingPinnedRefresh = false;
            pendingPinnedRefreshAnchor = undefined;
            triggerPinnedRefresh(nextAnchor);
            return;
        }
        if(locked) {
            testMid(mid);
        }
        else if(correctAfter) {
            setCorrectIndex(0);
        }
    }
    function setScrollDownListener() {
        waitForScrollBottom = true;
        if(!scrollDownListenerSetter) {
            scrollDownListenerSetter = new ListenerSetter();
            handleScrollSideEvent(chat.bubbles.scrollable.container, 'bottom', () => {
                unsetScrollDownListener();
            }, scrollDownListenerSetter);
        }
    }
    function unsetScrollDownListener(refreshPosition = true) {
        waitForScrollBottom = false;
        if(scrollDownListenerSetter) {
            scrollDownListenerSetter.removeAll();
            scrollDownListenerSetter = undefined;
        }
        if(refreshPosition) {
            setCorrectIndex(0);
        }
    }
    async function handleFollowingPinnedMessage() {
        locked = true;
        debug && log('handleFollowingPinnedMessage');
        try {
            setScrollDownListener();
            const setPeerPromise = chat.setPeerPromise;
            if(setPeerPromise instanceof Promise) {
                await setPeerPromise;
            }
            await getHeavyAnimationPromise();
            getCurrentIndexPromise && (await getCurrentIndexPromise);
            debug && log('handleFollowingPinnedMessage: unlock');
            locked = false;
        }
        catch(err) {
            log.error('handleFollowingPinnedMessage error:', err);
            locked = false;
            waitForScrollBottom = false;
            setCorrectIndex(0);
        }
    }
    function followPinnedMessage(mid) {
        const message = chat.getMessage(mid);
        if(!message) {
            return;
        }
        chat.setMessageId({lastMsgId: mid});
        (chat.setPeerPromise || Promise.resolve()).then(() => {
            handleFollowingPinnedMessage();
            testMid(pinnedIndex >= (count - 1) ? pinnedMaxMid : mid - 1);
        });
    }
    async function _setPinnedMessage(skipReveal = false) {
        const seq = ++renderSeq;
        if(destroyed) {
            return;
        }
        if(count) {
            const currentMid = pinnedMid;
            const currentIndex = pinnedIndex;
            const currentCount = count;
            const message = chat.getMessage(currentMid);
            if(!message) {
                return;
            }
            const fromTop = currentIndex > wasPinnedIndex;
            debug && log('setPinnedMessage: fromTop', fromTop, currentIndex, wasPinnedIndex);
            const writeTo = animatedSubtitle.getRow(currentIndex);
            const writeMediaTo = animatedMedia.getRow(currentIndex);
            writeMediaTo.classList.add('pinned-message-media');
            const loadPromises = [];
            const isMediaSet = await wrapReplyDivAndCaption({
                titleEl: null,
                subtitleEl: writeTo,
                message,
                mediaEl: writeMediaTo,
                loadPromises,
                animationGroup: chat.animationGroup,
                isSensitive: chat.isSensitive || backend.model.message.isSensitive(message),
                textColor: 'primary-text-color',
                canTranslate: translatesMessage(chat.type, message),
                middleware: writeTo.middlewareHelper.get()
            });
            if(destroyed || seq !== renderSeq) {
                return;
            }
            await Promise.all(loadPromises);
            if(destroyed || seq !== renderSeq) {
                return;
            }
            const isLast = currentIndex === 0;
            animatedCounter.container.classList.toggle('is-last', isLast);
            if(!isLast) {
                animatedCounter.setCount(currentCount - currentIndex);
            }
            isMedia = isMediaSet;
            updatePlateClasses();
            // Flip the plate visible only after content (text + media) is in
            // the DOM — otherwise the user sees an empty plate for a paint
            // frame while wrapReplyDivAndCaption is still resolving.
            if(!skipReveal) {
                plateSetHidden(false);
            }
            animatedSubtitle.animate(currentIndex, wasPinnedIndex);
            if(isMediaSet) {
                animatedMedia.animate(currentIndex, wasPinnedMediaIndex);
                wasPinnedMediaIndex = currentIndex;
            }
            else {
                animatedMedia.clearRows();
            }
            pinnedMessageBorder.render(currentCount, currentCount - currentIndex - 1);
            wasPinnedIndex = currentIndex;
            plate.container.dataset.mid = '' + backend.model.message.id(message);
            updateActionButton(message);
        }
        else {
            plateSetHidden(true);
            wasPinnedIndex = 0;
            updateActionButton();
        }
        isMany = count > 1;
        updatePlateClasses();
    }
    function getSingleInlineButton(message) {
        const replyMarkup = backend.model.message.replyMarkup(message);
        if(backend.model.keyboard.markupKind(replyMarkup) !== KeyboardMarkupKind.INLINE)
            return;
        const rows = replyMarkup.rows;
        if(rows.length !== 1 || rows[0].buttons.length !== 1)
            return;
        const button = rows[0].buttons[0];
        return button.text ? button : undefined;
    }
    function updateActionButton(message) {
        const oldBtn = actionContainer.querySelector('.pinned-container-action-button:not(.is-leaving)');
        // Join-call button: when the pinned message is a `telegram_call` web-page
        // preview, reuse the exact onclick the bubble web-page renderer attaches
        // (wrapUrl → internal-link dispatch), gated to that single type so no other
        // preview type produces an action here. Labelled `PinnedJoinCall`.
        const media = message?.media;
        const webPage = backend.model.media.kind(media) === MediaKind.WEB_PAGE ? media.webpage : undefined;
        const onCallClick = webPage && getWebPageActionOnClick(webPage, ['telegram_call']);
        const button = onCallClick ? undefined : getSingleInlineButton(message);
        let nextButtonKey;
        if(onCallClick) {
            nextButtonKey = `${backend.model.message.id(message)}:call:${webPage.url || webPage.id || ''}:${I18n.format('PinnedJoinCall', true)}`;
        } else if(button) {
            nextButtonKey = `${backend.model.message.id(message)}:inline:${backend.model.keyboard.buttonKind(button)}:${button.text}`;
        }
        if(nextButtonKey && oldBtn && currentActionButtonKey === nextButtonKey) {
            return;
        }
        if(!nextButtonKey && !oldBtn) {
            currentActionButtonKey = undefined;
            return;
        }
        const oldMiddleware = customButtonMiddleware;
        customButtonMiddleware = undefined;
        let newBtn;
        let buttonText;
        if(onCallClick) {
            buttonText = I18n.format('PinnedJoinCall', true);
            newBtn = createCustomActionButton({
                text: i18n('PinnedJoinCall'),
                onClick: onCallClick
            });
        }
        else if(button) {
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
            if(handler) {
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
        currentActionButtonKey = newBtn ? nextButtonKey : undefined;
        if(newBtn) {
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
        hasCustomActionButton = !!newBtn;
        updatePlateClasses();
        if(oldBtn) {
            oldBtn.classList.add('is-leaving');
            setTimeout(() => {
                oldBtn.remove();
                oldMiddleware?.destroy();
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
        if(typeof opts.text === 'string') {
            btn.textContent = opts.text;
        }
        else {
            btn.append(opts.text);
        }
        if(opts.onClick) {
            attachClickEvent(btn, opts.onClick, {listenerSetter});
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
            if(v)
                plateSetHidden(true);
            else if(count > 0)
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
            return pinnedMid ? {mid: pinnedMid, index: pinnedIndex, count} : undefined;
        },
        prepareInitial: async({mid, index, count: hintCount}) => {
            if(destroyed || userHidden || !mid || pinnedMid === mid)
                return;
            if(!chat.getMessage(mid))
                return;
            pinnedMid = mid;
            pinnedIndex = index !== null && index !== void 0 ? index : 0;
            count = Math.max(hintCount !== null && hintCount !== void 0 ? hintCount : 1, pinnedIndex + 1);
            const expectedSeq = renderSeq + 1;
            await _setPinnedMessage(true);
            if(destroyed || expectedSeq !== renderSeq)
                return;
            prepared = true;
        },
        revealPrepared: () => {
            if(destroyed || !prepared)
                return;
            prepared = false;
            plateSetHidden(false);
        },
        destroy: () => {
            destroyed = true;
            ++renderSeq;
            setCorrectIndexThrottled.clear();
            currentActionButtonKey = undefined;
            animatedMedia.destroy();
            animatedSubtitle.destroy();
            animatedCounter.destroy();
            customButtonMiddleware?.destroy();
            customButtonMiddleware = undefined;
            listenerSetter.removeAll();
            unsetScrollDownListener(false);
            plate.destroy();
        }
    };
    return controller;
}
