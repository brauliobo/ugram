var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import AppSelectPeers from '@components/appSelectPeers';
import PopupElement, {createPopup, PopupContext} from '@components/popups/indexTsx';
import {i18n} from '@lib/langPack';
import TransitionSlider from '@components/transition';
import appNavigationController from '@components/appNavigationController';
import Row from '@components/row';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import {avatarNew} from '@components/avatarNew';
import {makeMediaSize} from '@helpers/mediaSize';
import getDialogIndex from '@appManagers/utils/dialogs/getDialogIndex';
import deferredPromise from '@helpers/cancellablePromise';
import findUpAttribute from '@helpers/dom/findUpAttribute';
import cancelEvent from '@helpers/dom/cancelEvent';
import {simulateClickEvent} from '@helpers/dom/clickEvent';
import rootScope from '@lib/rootScope';
import apiManagerProxy from '@lib/apiManagerProxy';
import createTopPeersList from '@components/topPeersList';
import findAndSplice from '@helpers/array/findAndSplice';
import FoldersTabs from '@components/foldersTabs';
import {observeResize} from '@components/resizeObserver';
import {render} from 'solid-js/web';
import {selectTarget} from '@components/horizontalMenu';
import whichChild from '@helpers/dom/whichChild';
import showLimitPopup from '@components/popups/limit';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {createSignal, Show, untrack, useContext} from 'solid-js';
import fastSmoothScroll from '@helpers/fastSmoothScroll';
import {REAL_FOLDERS} from '@lib/appManagers/constants';
import {shouldOpenForumTopicSelector, updateForwardSelection} from '@components/popups/forwardShareSelection';
function wrapTopicRow(_a) {
    return __awaiter(this, arguments, void 0, function* ({peerId, threadId, middleware}) {
        const size = makeMediaSize(32, 32);
        const row = new Row({
            title: threadId ? yield wrapPeerTitle({peerId, threadId}) : i18n('AllMessages'),
            clickable: true
        });
        row.container.dataset.peerId = [peerId, threadId].filter(Boolean).join('_');
        row.container.classList.add('selector-forum-topic');
        row.container.setAttribute('aria-label', row.title.textContent);
        row.container.setAttribute('role', 'button');
        row.container.tabIndex = 0;
        row.container.addEventListener('keydown', (event) => {
            if(event.repeat || (event.key !== 'Enter' && event.key !== ' ')) {
                return;
            }
            cancelEvent(event);
            simulateClickEvent(row.container);
        });
        const media = row.createMedia('abitbigger');
        if(threadId) {
            const avatar = avatarNew({
                peerId,
                threadId,
                middleware,
                size: size.width,
                wrapOptions: {
                    middleware,
                    textColor: 'primary-text-color',
                    customEmojiSize: size
                }
            });
            yield avatar.readyThumbPromise;
            media.append(avatar.node);
        }
        else {
            media.append(wrapEmojiText('💬'));
            row.container.classList.add('selector-forum-topic-all');
        }
        return row.container;
    });
}
export default function showPickUserPopup(options) {
    let multiSelect;
    if(typeof (options.multiSelect) === 'boolean') {
        multiSelect = options.multiSelect ? 'enabled' : 'disabled';
    }
    else {
        multiSelect = options.multiSelect;
    }
    multiSelect || (multiSelect = 'disabled');
    const _onSelect = options.onSelect;
    const [show, setShow] = createSignal(false);
    const [canGoBack, setCanGoBack] = createSignal(false);
    const [multiSelectMode, setMultiSelectMode] = createSignal(multiSelect);
    let selector;
    let forumSelector;
    let transition;
    let forumNavigationItem;
    let forumPeerId;
    let btnConfirm;
    let isMonoforum = false;
    const selected = [];
    let context;
    let managers;
    let middleware;
    let night;
    const tabsContainer = document.createElement('div');
    tabsContainer.classList.add('tabs-container');
    let busy = false;
    const finalize = () => __awaiter(this, void 0, void 0, function* () {
        if(busy) {
            return;
        }
        busy = true;
        try {
            const res = _onSelect(selected);
            if(res instanceof Promise) {
                yield res;
            }
            busy = false;
        }
        catch(err) {
            busy = false;
            throw err;
        }
        setShow(false);
    });
    const onSingleSelect = (sel, key, adding) => __awaiter(this, void 0, void 0, function* () {
        var _a;
        key = '' + key;
        const [_peerId, _threadId] = key.split('_');
        const peerId = _peerId.toPeerId();
        const threadId = _threadId ? +_threadId : undefined;
        const item = {
            peerId,
            threadId: isMonoforum ? undefined : threadId,
            monoforumThreadId: isMonoforum ? threadId : undefined,
            key
        };
        const nextSelection = updateForwardSelection(selected, item, adding);
        selected.splice(0, selected.length, ...nextSelection);
        (_a = options.onSelectionChange) === null || _a === void 0 ? void 0 : _a.call(options, selected.slice());
        if((sel.multiSelect === 'enabled' && selected.length) || !selected.length) {
            return;
        }
        yield finalize();
    });
    const onBackClick = () => {
        if(forumSelector) {
            const selectedTopicKeys = forumSelector.getSelected();
            const selectedParentKeys = selector.getSelected().filter((key) => key !== forumPeerId);
            if(selectedTopicKeys.length) {
                selectedParentKeys.push(forumPeerId);
            }
            selector.replaceSelection(selectedParentKeys);
            selector.setMultiSelectMode(forumSelector.multiSelect);
            forumSelector = undefined;
            forumPeerId = undefined;
        }
        transition === null || transition === void 0 ? void 0 : transition(selector.container);
        if(forumNavigationItem) {
            appNavigationController.removeItem(forumNavigationItem);
            forumNavigationItem = undefined;
        }
        setCanGoBack(false);
    };
    const createForumSelector = (_a) => __awaiter(this, [_a], void 0, function* ({peerId, placeholder, isMonoforum: _isMonoforum}) {
        const fsMiddlewareHelper = middleware.create();
        const fsMiddleware = fsMiddlewareHelper.get();
        const deferred = deferredPromise();
        let offsetIndex, lastQuery, firstRender = true;
        isMonoforum = _isMonoforum;
        forumPeerId = peerId;
        const selectedTopicKeys = selected
            .filter((item) => item.peerId === peerId)
            .map((item) => item.key);
        const fs = forumSelector = new AppSelectPeers({
            middleware: fsMiddleware,
            appendTo: tabsContainer,
            managers,
            rippleEnabled: false,
            night,
            multiSelect,
            showSelectedChips: options.showSelectedChips,
            placeholder,
            peerType: ['custom'],
            onChange: (length, changes) => {
                changes.forEach(({key, add}) => onSingleSelect(fs, key, add));
            },
            getMoreCustom: (q, middleware) => __awaiter(this, void 0, void 0, function* () {
                if(lastQuery !== q) {
                    offsetIndex = undefined;
                    lastQuery = q;
                }
                const limit = 20;
                let result;
                if(_isMonoforum) {
                    result = yield managers.monoforumDialogsStorage.getDialogs({
                        parentPeerId: peerId,
                        limit,
                        offsetIndex
                    });
                }
                else {
                    result = yield managers.dialogsStorage.getDialogs({
                        query: q,
                        filterId: peerId,
                        limit,
                        skipMigrated: true,
                        offsetIndex
                    });
                }
                if(!middleware()) {
                    return;
                }
                offsetIndex = getDialogIndex(result.dialogs[result.dialogs.length - 1]);
                return {
                    result: _isMonoforum ?
                        result.dialogs.map((dialog) => dialog.peerId) :
                        result.dialogs.map((forumTopic) => forumTopic.id),
                    isEnd: result.isEnd
                };
            }),
            renderResultsFunc: (threadIds, append) => __awaiter(this, void 0, void 0, function* () {
                if(firstRender) {
                    firstRender = false;
                    if(apiManagerProxy.isBotforum(peerId)) {
                        threadIds.unshift(undefined);
                    }
                }
                const promises = threadIds.map((threadId) => {
                    return wrapTopicRow({peerId, threadId, middleware: fsMiddleware});
                });
                const elements = yield Promise.all(promises);
                elements.forEach((element) => {
                    const sel = fs.selected.has(element.dataset.peerId);
                    element.prepend(fs.checkbox(sel));
                });
                fs.list[!append ? 'append' : 'prepend'](...elements);
            }),
            // placeholderSizes: _isMonoforum ? undefined : {
            //   avatarSize: 32,
            //   avatarMarginRight: 72 - 32 - 17,
            //   marginVertical: 8,
            //   marginLeft: 17,
            //   lineMarginVertical: 11,
            //   gapVertical: 0,
            //   totalHeight: 48,
            //   statusWidth: 0,
            //   noSecondLine: true,
            //   night
            // },
            onFirstRender: () => {
                deferred.resolve();
            },
            noSearch: _isMonoforum && !selectedTopicKeys.length
        });
        fs.setMultiSelectMode(selector.multiSelect);
        fs.addInitial(selectedTopicKeys);
        fs.container.classList.add('tabs-tab');
        fs.container.middlewareHelper = fsMiddlewareHelper;
        if(_isMonoforum && fs.selectorSearch) {
            fs.selectorSearch.inputSearch.container.classList.add('hide');
        }
        yield deferred;
        setCanGoBack(true);
        transition === null || transition === void 0 ? void 0 : transition(fs.container);
        const navigationItem = forumNavigationItem = {
            type: 'popup',
            onPop: () => {
                onBackClick();
            }
        };
        appNavigationController.pushItem(navigationItem);
        middleware.onClean(() => {
            isMonoforum = false;
            appNavigationController.removeItem(navigationItem);
        });
    });
    const createFolderTabs = (afterElement) => {
        let menu;
        let prevId = -1;
        const mount = document.createElement('div');
        mount.classList.add('popup-forward-folder-tabs-container', 'collapsable');
        mount.dataset.testid = 'forward-share-folder-filters';
        afterElement.after(mount);
        let scrollableContext;
        const sectionContainer = selector.selectorSearch.section.container;
        const unobserve = observeResize(sectionContainer, () => {
            mount.style.top = sectionContainer.offsetHeight + 'px';
        });
        const lateMiddleware = untrack(() => context.lateMiddlewareHelper).get();
        lateMiddleware.onClean(unobserve);
        const deferred = deferredPromise();
        const scrollToStart = (callback) => {
            let clicked = false;
            const onFinish = () => {
                if(!clicked) {
                    clicked = true;
                    callback();
                }
            };
            fastSmoothScroll({
                container: selector.scrollable.container,
                element: selector.section.container,
                position: 'start',
                getElementPosition: ({elementPosition}) => elementPosition -
                    mount.offsetHeight -
                    sectionContainer.offsetHeight,
                startCallback: ({duration, path}) => {
                    if(path >= 0)
                        onFinish();
                    else
                        setTimeout(onFinish, Math.max(0, duration / 2));
                }
            }).finally(callback);
        };
        const onTabClick = (target, id) => {
            return selectTarget({
                target,
                id,
                tabs: menu,
                onClick: () => __awaiter(this, void 0, void 0, function* () {
                    var _a;
                    const filterId = +(target.dataset.filterId || 0);
                    const available = REAL_FOLDERS.has(filterId) ||
                        ((_a = yield rootScope.managers.filtersStorage.isFilterIdAvailable(filterId)) !== null && _a !== void 0 ? _a : true);
                    if(!available) {
                        showLimitPopup('folders');
                        return false;
                    }
                    if(prevId !== -1) {
                        yield new Promise((resolve) => scrollToStart(resolve));
                    }
                    selector.setFolderId(filterId);
                    prevId = id;
                }),
                prevId,
                scrollableX: scrollableContext
            });
        };
        const dispose = render(() => FoldersTabs({
            scrollableProps: {
                class: 'popup-forward-folder-tabs',
                scrollableProps: {
                    contextRef: (ref) => scrollableContext = ref
                }
            },
            menuProps: {
                ref: (ref) => {
                    menu = ref;
                    queueMicrotask(() => __awaiter(this, void 0, void 0, function* () {
                        const first = ref.firstElementChild;
                        if(first)
                            yield onTabClick(first, 0);
                        deferred.resolve();
                    }));
                },
                onClick: (e) => {
                    cancelEvent(e);
                    const target = findUpAttribute(e.target, 'data-filter-id');
                    if(!target)
                        return;
                    const id = whichChild(target);
                    onTabClick(target, id);
                }
            },
            gradientProps: {
                color: 'background',
                className: 'popup-forward-folder-tabs-gradient'
            }
        }), mount);
        lateMiddleware.onClean(dispose);
        selector.onSearchChange = (query) => {
            mount.classList.toggle('is-collapsed', !!query);
        };
        return deferred;
    };
    function Inner() {
        context = useContext(PopupContext);
        managers = untrack(() => context.managers);
        middleware = untrack(() => context.middlewareHelper.get());
        night = untrack(() => context.night);
        selector = new AppSelectPeers(Object.assign(Object.assign({}, options), {multiSelect,
            middleware, appendTo: tabsContainer, onChange: (length, changes) => {
                var _a;
                btnConfirm === null || btnConfirm === void 0 ? void 0 : btnConfirm.classList.toggle('is-visible', !!length);
                changes.forEach(({key, add}) => onSingleSelect(selector, key, add));
                (_a = options.onChange) === null || _a === void 0 ? void 0 : _a.call(options, length, changes);
            }, onSelect: (peerId, adding, e) => __awaiter(this, void 0, void 0, function* () {
                var _a;
                if(!options.useTopics) {
                    return;
                }
                const isForum = apiManagerProxy.isForum(peerId);
                const isBotforum = apiManagerProxy.isBotforum(peerId);
                const isMonoforum = peerId.isAnyChat() && !isForum && !isBotforum &&
                    (yield managers.appPeersManager.canManageDirectMessages(peerId)) &&
                    (yield managers.appPeersManager.isMonoforum(peerId));
                if(!adding && (isForum || isBotforum || isMonoforum)) {
                    const nextSelection = selected.filter((item) => item.peerId !== peerId);
                    selected.splice(0, selected.length, ...nextSelection);
                    (_a = options.onSelectionChange) === null || _a === void 0 ? void 0 : _a.call(options, selected.slice());
                    return;
                }
                if(shouldOpenForumTopicSelector({
                    useTopics: options.useTopics,
                    isForum,
                    isBotforum,
                    isMonoforum
                })) {
                    createForumSelector({
                        peerId,
                        placeholder: options.placeholder,
                        isMonoforum
                    });
                    return false;
                }
            }), onFirstRender: () => {
                setShow(true);
                selector.checkForTriggers();
                if(!IS_TOUCH_SUPPORTED && selector.inputSearch) {
                    selector.inputSearch.input.focus();
                }
            }, noPlaceholder: true, rippleEnabled: false, avatarSize: 'abitbigger', managers,
            night, noInstantLoad: true, noSearch: options.noSearch}));
        selector.container.classList.add('tabs-tab');
        selector.container.classList.toggle('recipient-grid', !!options.recipientGrid);
        selector.selectorSearch.section.container.dataset.testid = 'forward-share-search';
        selector.section.container.dataset.testid = 'forward-share-recipient-list';
        const originalSetMultiSelectMode = selector.setMultiSelectMode.bind(selector);
        selector.setMultiSelectMode = (mode) => {
            originalSetMultiSelectMode(mode);
            setMultiSelectMode(mode);
        };
        setMultiSelectMode(selector.multiSelect);
        const loadPromises = [];
        if(options.showTopPeers) {
            const {group, promise} = createTopPeersList({
                middleware,
                className: 'popup-forward-top-peers collapsable',
                modifyPeers: (peers) => {
                    findAndSplice(peers, (peer) => peer.id === rootScope.myId);
                    peers.unshift({
                        id: rootScope.myId,
                        rating: 0
                    });
                    return peers;
                }
            });
            group.container.dataset.testid = 'forward-share-recent-peers';
            selector.heightContainer.before(group.container);
            loadPromises.push(createFolderTabs(group.container));
            const prevOnSearchChange = selector.onSearchChange;
            selector.onSearchChange = (query) => {
                group.container.classList.toggle('is-collapsed', !!query);
                prevOnSearchChange === null || prevOnSearchChange === void 0 ? void 0 : prevOnSearchChange(query);
            };
            if(multiSelect !== 'disabled')
                promise.then(() => {
                    const topPeerElements = group.list.querySelectorAll('.chatlist-chat');
                    topPeerElements.forEach((el) => {
                        const peerId = el.dataset.peerId.toPeerId();
                        const sel = selector.selected.has(peerId);
                        el.prepend(selector.checkbox(sel, 'white'));
                    });
                });
        }
        else if(options.recipientGrid) {
            loadPromises.push(createFolderTabs(selector.selectorSearch.section.container));
        }
        if(options.initial) {
            selector.addInitial(options.initial);
        }
        selector.container.classList.add('active');
        if(options.useTopics) {
            transition = TransitionSlider({
                content: tabsContainer,
                type: 'tabs',
                transitionTime: 150,
                animateFirst: false,
                onTransitionEnd: (id) => {
                    if(!id) {
                        Array.from(tabsContainer.children).forEach((el) => {
                            var _a;
                            if(el !== selector.container) {
                                (_a = el.middlewareHelper) === null || _a === void 0 ? void 0 : _a.destroy();
                                el.remove();
                            }
                        });
                    }
                    else {
                        selector.clearInput();
                    }
                }
            });
            transition(selector.container);
        }
        Promise.all(loadPromises).then(() => {
            selector.loadFirst();
        });
        return tabsContainer;
    }
    function FooterInner() {
        if(options.footer) {
            return options.footer({multiSelect: multiSelectMode});
        }
        return (<PopupElement.FooterButton confirm callback={() => {
                finalize();
            }} {...(options.footerButtonProps || {})}/>);
    }
    createPopup(() => {
        return (<PopupElement class="popup-forward" containerClass={options.autoHeight ? 'popup-forward-auto-height' : undefined} containerProps={options.containerProps} closable show={show()} onClose={() => {
                var _a;
                (_a = options.onClose) === null || _a === void 0 ? void 0 : _a.call(options);
            }} onCloseAfterTimeout={() => {
                var _a;
                selector === null || selector === void 0 ? void 0 : selector.destroy();
                selector = undefined;
                (_a = options.onCloseAfterTimeout) === null || _a === void 0 ? void 0 : _a.call(options);
            }} btnConfirmOnEnter={options.btnConfirmOnEnter}>
        <PopupElement.Header>
          <PopupElement.CloseButton ariaLabel={canGoBack() ? 'Back' : 'Close'} canGoBack={canGoBack()} onBackClick={onBackClick}/>
          <PopupElement.Title title={options.titleLangKey}/>
        </PopupElement.Header>
        <PopupElement.Body>
          <Inner />
        </PopupElement.Body>
        <Show when={multiSelect !== 'disabled' || options.footer}>
          <PopupElement.Footer class="popup-forward-footer" floating>
            <FooterInner />
          </PopupElement.Footer>
        </Show>
      </PopupElement>);
    });
    return {
        get selector() {
            return selector;
        },
        getSelected() {
            return selected.slice();
        },
        hide() {
            setShow(false);
        },
        finalize
    };
}
export function showPickUser2Popup(_a) {
    return __awaiter(this, arguments, void 0, function* ({peerType, filterPeerTypeBy, chatRightsActions, multiSelect, limit, limitCallback, titleLangKey, placeholder, exceptSelf}) {
        return new Promise((resolve, reject) => {
            var _a;
            let resolved = false;
            const popup = showPickUserPopup({
                peerType,
                placeholder: placeholder || 'SelectChat',
                onSelect: (chosen) => {
                    // The footer button stays clickable with an empty selection — treat
                    // that as a cancel (onClose rejects) instead of resolving with [].
                    if(!chosen.length) {
                        return;
                    }
                    resolved = true;
                    resolve((multiSelect ? chosen.map((c) => c.peerId) : chosen[0].peerId));
                },
                multiSelect,
                // The batch is confirmed via the floating footer button, which needs a
                // label — an unlabeled FooterButton renders as an empty bar.
                footerButtonProps: multiSelect ? {langKey: 'Send'} : undefined,
                filterPeerTypeBy,
                chatRightsActions,
                titleLangKey,
                exceptSelf,
                onClose: () => {
                    if(!resolved) {
                        reject();
                    }
                }
            });
            if(limit) {
                (_a = popup.selector) === null || _a === void 0 ? void 0 : _a.setLimit(limit, limitCallback);
            }
        });
    });
}
export function showPickUser3Popup() {
    return __awaiter(this, arguments, void 0, function* (types = ['users', 'bots', 'groups', 'channels'], chatRightsActions) {
        if(!Array.isArray(types)) {
            types = [];
        }
        const filterPeerTypeBy = AppSelectPeers.convertPeerTypes(types);
        const peerType = ['dialogs'];
        if(types.includes('users'))
            peerType.push('contacts');
        if(!filterPeerTypeBy.length) {
            throw undefined;
        }
        return showPickUser2Popup({
            peerType,
            filterPeerTypeBy,
            chatRightsActions,
            titleLangKey: 'ShareWith'
        });
    });
}
export function showSharingPickerPopup(options) {
    var _a, _b, _c;
    (_a = options.chatRightsActions) !== null && _a !== void 0 ? _a : (options.chatRightsActions = ['send_plain']);
    (_b = options.placeholder) !== null && _b !== void 0 ? _b : (options.placeholder = 'ShareModal.Search.Placeholder');
    (_c = options.selfPresence) !== null && _c !== void 0 ? _c : (options.selfPresence = 'ChatYourSelf');
    return showPickUserPopup(Object.assign(Object.assign({titleLangKey: 'ShareWith', showTopPeers: false, recipientGrid: true,
        // Default the floating footer button's label to "Send" — without this the
        // PopupElement.FooterButton renders as an empty purple bar in multi-select
        // mode (single-select callers complete via row click and never see it).
        footerButtonProps: {langKey: 'Send'}}, options), {peerType: ['dialogs', 'contacts']}));
}
export function showSharingPicker2Popup(options) {
    return new Promise((resolve, reject) => {
        let resolved = false;
        showSharingPickerPopup(Object.assign(Object.assign({}, (options || {})), {onSelect: (chosen) => {
                resolved = true;
                resolve(chosen[0]);
            }, onClose: () => {
                if(!resolved) {
                    reject();
                }
            }}));
    });
}
export function showReplyPickerPopup(options = {}) {
    return showSharingPicker2Popup(Object.assign({placeholder: 'ReplyToDialog', selfPresence: 'SavedMessagesInfoQuote'}, options));
}
export function showContactPickerPopup() {
    return new Promise((resolve, reject) => {
        let resolved = false;
        showPickUserPopup({
            titleLangKey: 'Contacts',
            peerType: ['contacts'],
            placeholder: 'Search',
            onSelect: (chosen) => {
                resolved = true;
                resolve(chosen[0].peerId);
            },
            onClose: () => {
                if(!resolved) {
                    reject();
                }
            }
        });
    });
}
