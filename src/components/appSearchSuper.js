var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { getOverlayRoot } from '@helpers/appWindow';
import appDialogsManager, { DIALOG_LIST_ELEMENT_TAG } from '@lib/appDialogsManager';
import { logger } from '@lib/logger';
import rootScope from '@lib/rootScope';
import { createSearchGroup } from '@components/searchGroup';
import { horizontalMenu } from '@components/horizontalMenu';
import LazyLoadQueue from '@components/lazyLoadQueue';
import { putPreloader } from '@components/putPreloader';
import ripple from '@components/ripple';
import { ScrollableX } from '@components/scrollable';
import useHeavyAnimationCheck, { getHeavyAnimationPromise } from '@hooks/useHeavyAnimationCheck';
import { i18n, join } from '@lib/langPack';
import findUpClassName from '@helpers/dom/findUpClassName';
import { getMiddleware } from '@helpers/middleware';
import SortedUserList from '@components/sortedUserList';
import findUpTag from '@helpers/dom/findUpTag';
import appSidebarRight from '@components/sidebarRight';
import mediaSizes from '@helpers/mediaSizes';
import appImManager from '@lib/appImManager';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import handleTabSwipe from '@helpers/dom/handleTabSwipe';
import windowSize from '@helpers/windowSize';
import { formatPhoneNumber } from '@helpers/formatPhoneNumber';
import { ButtonMenuSync } from '@components/buttonMenu';
import showForwardPopup from '@components/popups/forward';
import PopupDeleteMessages from '@components/popups/deleteMessages';
import Row from '@components/row';
import htmlToDocumentFragment from '@helpers/dom/htmlToDocumentFragment';
import { SearchSelection } from '@components/chat/selection';
import { attachClickEvent, simulateClickEvent } from '@helpers/dom/clickEvent';
import AppMediaViewer from '@components/mediaViewer';
import lockTouchScroll from '@helpers/dom/lockTouchScroll';
import copy from '@helpers/object/copy';
import safeAssign from '@helpers/object/safeAssign';
import findAndSplice from '@helpers/array/findAndSplice';
import setInnerHTML from '@helpers/dom/setInnerHTML';
import choosePhotoSize from '@appManagers/utils/photos/choosePhotoSize';
import wrapWebPageDescription from '@components/wrappers/webPageDescription';
import wrapWebPageTitle from '@components/wrappers/webPageTitle';
import wrapAbbreviation from '@richTextProcessor/wrapAbbreviation';
import matchUrl from '@richTextProcessor/matchUrl';
import wrapPlainText from '@richTextProcessor/wrapPlainText';
import wrapRichText from '@richTextProcessor/wrapRichText';
import wrapSenderToPeer from '@components/wrappers/senderToPeer';
import wrapSentTime from '@components/wrappers/sentTime';
import getMediaFromMessage from '@appManagers/utils/messages/getMediaFromMessage';
import filterMessagesByInputFilter from '@appManagers/utils/messages/filterMessagesByInputFilter';
import getChatMembersString from '@components/wrappers/getChatMembersString';
import getUserStatusString from '@components/wrappers/getUserStatusString';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import { attachContextMenuListener } from '@helpers/dom/attachContextMenuListener';
import contextMenuController from '@helpers/contextMenuController';
import positionMenu from '@helpers/positionMenu';
import apiManagerProxy from '@lib/apiManagerProxy';
import ListenerSetter from '@helpers/listenerSetter';
import wrapDocument from '@components/wrappers/document';
import wrapPhoto from '@components/wrappers/photo';
import wrapVideo from '@components/wrappers/video';
import wrapMediaSpoiler, { hasSensitiveSpoiler, onMediaSpoilerClick } from '@components/wrappers/mediaSpoiler';
import filterAsync from '@helpers/array/filterAsync';
import ChatContextMenu, { getSponsoredMessageButtons } from '@components/chat/contextMenu';
import PopupElement from '@components/popups';
import getParticipantRank from '@appManagers/utils/chats/getParticipantRank';
import { NULL_PEER_ID } from '@appManagers/constants';
import createParticipantContextMenu from '@helpers/dom/createParticipantContextMenu';
import findAndSpliceAll from '@helpers/array/findAndSpliceAll';
import deferredPromise from '@helpers/cancellablePromise';
import { children, createEffect, createRoot, For, on } from 'solid-js';
import { StoriesProfileList } from '@components/stories/profileList';
import Button from '@components/button';
import anchorCallback from '@helpers/dom/anchorCallback';
import PopupPremium from '@components/popups/premium';
import { ChatType } from './chat/chatType';
import getFwdFromName from '@appManagers/utils/messages/getFwdFromName';
import setBlankToAnchor from '@richTextProcessor/setBlankToAnchor';
import cancelClickOrNextIfNotClick from '@helpers/dom/cancelClickOrNextIfNotClick';
import numberThousandSplitter from '@helpers/number/numberThousandSplitter';
import { ALL_COLLECTIONS_ID } from '@components/stargifts/profileStore';
import { getFirstChild } from '@solid-primitives/refs';
import SortedDialogList from '@components/sortedDialogList';
import Icon from '@components/icon';
import { showAdReport } from '@components/popups/reportAd';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import { isSensitive } from '@helpers/restrictions';
import { isMessageSensitive } from '@appManagers/utils/messages/isMessageRestricted';
import { StarGiftsProfileTab } from '@components/stargifts/profileList';
import wrapSticker from '@components/wrappers/sticker';
import { unwrap } from 'solid-js/store';
import { usePeer } from '@helpers/solid/peers';
import { useAppState } from '@stores/appState';
import { AutonomousSavedDialogList } from '@components/autonomousDialogList/savedDialogs';
import SetTransition from '@components/singleTransition';
import liteMode from '@helpers/liteMode';
import { wrapGlobalPostsSearch } from './sidebarLeft/globalPostsSearch';
import createMiddleware from '@helpers/solid/createMiddleware';
import Tabs from '@components/tabs';
import Section from '@components/section';
import copyMessageMediaWithFeedback from '@components/copyMessageMediaWithFeedback';
import createTopPeersList from '@components/topPeersList';
import { fastRaf } from '@helpers/schedulers';
import { getMediaTypeForProfileTab, orderMediaTabsByMain } from '@components/sharedMediaProfileTab';
import { supportsSharedMediaScrollDate } from '@components/sharedMediaScrollDate';
import createSharedMediaScrollDateBadge from '@components/sharedMediaScrollDateBadge';
class SearchContextMenu {
    constructor(attachTo, searchSuper, listenerSetter) {
        this.attachTo = attachTo;
        this.searchSuper = searchSuper;
        this.listenerSetter = listenerSetter;
        this.onGotoClick = () => {
            appImManager.setInnerPeer({
                peerId: this.peerId,
                lastMsgId: this.mid,
                threadId: this.searchSuper.mediaTab.type === 'saved' ? this.searchSuper.searchContext.peerId : this.searchSuper.searchContext.threadId
            });
        };
        this.onCopyMediaClick = () => {
            copyMessageMediaWithFeedback({
                message: this.message,
                button: this.copyMediaButton
            });
        };
        this.onForwardClick = () => {
            if (this.searchSuper.selection.isSelecting) {
                simulateClickEvent(this.searchSuper.selection.selectionForwardBtn);
            }
            else {
                showForwardPopup({
                    [this.peerId]: [this.mid]
                });
            }
        };
        this.onSelectClick = () => {
            this.searchSuper.selection.toggleByElement(this.target);
        };
        this.onClearSelectionClick = () => {
            this.searchSuper.selection.cancelSelection();
        };
        this.onDeleteClick = () => {
            if (this.searchSuper.selection.isSelecting) {
                simulateClickEvent(this.searchSuper.selection.selectionDeleteBtn);
            }
            else {
                PopupElement.createPopup(PopupDeleteMessages, this.peerId, [this.mid], ChatType.Chat);
            }
        };
        this.managers = searchSuper.managers;
        const onContextMenu = (e) => {
            if (this.init) {
                this.init();
                this.init = null;
            }
            let item;
            try {
                item = findUpClassName(e.target, 'search-super-item');
            }
            catch (e) { }
            // stories have their own context menu in StoriesProfileTab
            const isStory = !!findUpClassName(e.target, 'search-super-content-stories');
            if (isStory)
                return;
            if (!item)
                return;
            // cross-realm-safe `instanceof MouseEvent` (excludes touch, survives the Document PiP window)
            if (!('touches' in e))
                e.preventDefault();
            if (this.element.classList.contains('active')) {
                return false;
            }
            if (!('touches' in e))
                e.cancelBubble = true;
            const r = () => __awaiter(this, void 0, void 0, function* () {
                this.target = item;
                this.peerId = item.dataset.peerId.toPeerId();
                this.mid = +item.dataset.mid;
                this.isSelected = searchSuper.selection.isMidSelected(this.peerId, this.mid);
                this.message = yield this.managers.appMessagesManager.getMessageByPeer(this.peerId, this.mid);
                this.noForwards = searchSuper.selection.isSelecting ?
                    this.searchSuper.selection.selectionForwardBtn.classList.contains('hide') :
                    !(yield this.managers.appMessagesManager.canForward(this.message));
                this.selectedMessages = searchSuper.selection.isSelecting ? yield searchSuper.selection.getSelectedMessages() : undefined;
                // this.isSavedDialog = !!(searchSuper.searchContext.peerId === rootScope.myId && searchSuper.searchContext.threadId);
                const f = yield Promise.all(this.buttons.map((button) => __awaiter(this, void 0, void 0, function* () {
                    let good;
                    if (this.searchSuper.selection.isSelecting && !button.withSelection) {
                        good = false;
                    }
                    else {
                        good = button.verify ? !!(yield button.verify()) : true;
                    }
                    button.element.classList.toggle('hide', !good);
                    return good;
                })));
                if (!f.some((v) => v)) {
                    return;
                }
                item.classList.add('menu-open');
                positionMenu(e, this.element);
                contextMenuController.openBtnMenu(this.element, () => {
                    item.classList.remove('menu-open');
                });
            });
            r();
        };
        attachContextMenuListener({
            element: attachTo,
            callback: onContextMenu,
            listenerSetter
        });
    }
    init() {
        this.buttons = [{
                icon: 'forward',
                text: 'Forward',
                onClick: this.onForwardClick,
                verify: () => !this.noForwards
            }, {
                icon: 'forward',
                text: 'Message.Context.Selection.Forward',
                onClick: this.onForwardClick,
                verify: () => this.searchSuper.selection.isSelecting && !this.noForwards,
                withSelection: true
            }, this.copyMediaButton = {
                icon: 'copy',
                text: 'MediaViewer.Context.Copy',
                onClick: this.onCopyMediaClick,
                verify: () => !this.searchSuper.selection.isSelecting &&
                    ChatContextMenu.canCopyMedia(this.message, undefined, this.noForwards, this.attachTo),
                keepOpen: true
            }, {
                icon: 'download',
                text: 'MediaViewer.Context.Download',
                onClick: () => ChatContextMenu.onDownloadClick(this.message, this.noForwards, this.attachTo),
                verify: () => !this.searchSuper.selection.isSelecting && ChatContextMenu.canDownload(this.message, undefined, this.noForwards, this.attachTo)
            }, {
                icon: 'download',
                text: 'Message.Context.Selection.Download',
                onClick: () => ChatContextMenu.onDownloadClick(this.selectedMessages, this.noForwards, this.attachTo),
                verify: () => this.searchSuper.selection.isSelecting && ChatContextMenu.canDownload(this.selectedMessages, undefined, this.noForwards, this.attachTo),
                withSelection: true
            }, {
                icon: 'message',
                text: 'Message.Context.Goto',
                onClick: this.onGotoClick,
                withSelection: true
            }, {
                icon: 'select',
                text: 'Message.Context.Select',
                onClick: this.onSelectClick,
                verify: () => !this.isSelected,
                withSelection: true
            }, {
                icon: 'select',
                text: 'Message.Context.Selection.Clear',
                onClick: this.onClearSelectionClick,
                verify: () => this.isSelected,
                withSelection: true
            }, {
                icon: 'delete',
                className: 'danger',
                text: 'Delete',
                onClick: this.onDeleteClick,
                verify: () => !this.searchSuper.selection.isSelecting && this.managers.appMessagesManager.canDeleteMessage(this.message)
            }, {
                icon: 'delete',
                className: 'danger',
                text: 'Message.Context.Selection.Delete',
                onClick: this.onDeleteClick,
                verify: () => this.searchSuper.selection.isSelecting && this.searchSuper.selection.selectionDeleteBtn && !this.searchSuper.selection.selectionDeleteBtn.classList.contains('hide'),
                withSelection: true
            }];
        this.element = ButtonMenuSync({ buttons: this.buttons, listenerSetter: this.listenerSetter });
        this.element.classList.add('search-contextmenu', 'contextmenu');
        getOverlayRoot().append(this.element);
    }
}
export default class AppSearchSuper {
    constructor(options) {
        var _a;
        this.tabs = {};
        this.prevTabId = -1;
        this.lazyLoadQueue = new LazyLoadQueue();
        this.middleware = getMiddleware();
        this.historyStorage = {};
        this.usedFromHistory = {};
        this.nextRates = {};
        this.loadPromises = {};
        this.loaded = {};
        this.loadedChats = false;
        this.firstLoad = true;
        this.log = logger('SEARCH-SUPER');
        this.mediaTabsMap = new Map();
        this.asChatList = false;
        this.hideEmptyTabs = true;
        this.showSender = false;
        this.mediaFilterChangeId = 0;
        this.mediaCountersRefreshId = 0;
        this.mediaCountersVersion = 0;
        this.counters = {};
        this.mediaCounters = {};
        this.onTransitionStart = () => {
            this.container.classList.add('sliding');
        };
        this.onTransitionEnd = () => {
            this.container.classList.remove('sliding');
        };
        safeAssign(this, options);
        this.mediaTabsDefaultOrder = [...this.mediaTabs];
        (_a = this.slider) !== null && _a !== void 0 ? _a : (this.slider = appSidebarRight);
        this.container = document.createElement('div');
        this.container.classList.add('search-super');
        this.listenerSetter = new ListenerSetter();
        this.searchContextMenu = new SearchContextMenu(this.container, this, this.listenerSetter);
        this.selection = new SearchSelection(this, this.managers, this.listenerSetter);
        const navScrollableContainer = this.navScrollableContainer = document.createElement('div');
        navScrollableContainer.classList.add('search-super-tabs-scrollable', 'menu-horizontal-scrollable', 'sticky');
        const navScrollable = this.navScrollable = new ScrollableX(navScrollableContainer);
        navScrollable.container.classList.add('search-super-nav-scrollable');
        const nav = this.nav = document.createElement('nav');
        nav.classList.add('search-super-tabs', 'menu-horizontal-div');
        this.tabsMenu = nav;
        navScrollable.container.append(nav);
        for (const mediaTab of this.mediaTabs) {
            const menuTab = document.createElement('div');
            menuTab.classList.add('menu-horizontal-div-item');
            const span = document.createElement('span');
            span.classList.add('menu-horizontal-div-item-span');
            const i = document.createElement('i');
            i.classList.add('menu-horizontal-div-item-background');
            span.append(mediaTab.menuTabName = i18n(mediaTab.name));
            menuTab.append(i, span);
            ripple(menuTab);
            this.tabsMenu.append(menuTab);
            this.mediaTabsMap.set(mediaTab.type, mediaTab);
            mediaTab.menuTab = menuTab;
        }
        this.tabsContainer = document.createElement('div');
        this.tabsContainer.classList.add('search-super-tabs-container', 'tabs-container');
        let unlockScroll;
        if (IS_TOUCH_SUPPORTED) {
            this.swipeHandler = handleTabSwipe({
                element: this.tabsContainer,
                onSwipe: (xDiff, yDiff, e) => {
                    var _a, _b;
                    xDiff *= -1;
                    yDiff *= -1;
                    const prevId = this.selectTab.prevId();
                    const children = Array.from(this.tabsMenu.children);
                    const prevChild = this.mediaTabs[prevId];
                    if (prevChild.type === 'gifts' && ((_a = this.stargiftsActions) === null || _a === void 0 ? void 0 : _a.handleSwipe(xDiff, this.stargiftsSetCollection))) {
                        return;
                    }
                    if (prevChild.type === 'stories' && ((_b = this.storiesActions) === null || _b === void 0 ? void 0 : _b.handleSwipe(xDiff, this.storiesSetAlbum))) {
                        return;
                    }
                    let idx;
                    if (xDiff > 0) {
                        for (let i = prevId + 1; i < children.length; ++i) {
                            if (!children[i].classList.contains('hide')) {
                                idx = i;
                                break;
                            }
                        }
                    }
                    else {
                        for (let i = prevId - 1; i >= 0; --i) {
                            if (!children[i].classList.contains('hide')) {
                                idx = i;
                                break;
                            }
                        }
                    }
                    if (idx !== undefined) {
                        unlockScroll = lockTouchScroll(this.tabsContainer);
                        this.selectTab(idx);
                    }
                },
                verifyTouchTarget: (e) => {
                    return !findUpClassName(e.target, 'scrollable-x');
                }
            });
        }
        const noSectionTypes = new Set([
            'stories',
            'media',
            'gifts',
            'chats',
            'channels',
            'apps',
            'posts'
        ]);
        for (const mediaTab of this.mediaTabs) {
            const container = document.createElement('div');
            container.classList.add('search-super-tab-container', 'search-super-container-' + mediaTab.type, 'tabs-tab');
            const content = document.createElement('div');
            content.classList.add('search-super-content-container', 'search-super-content-' + mediaTab.type);
            container.append(content);
            const useSection = !noSectionTypes.has(mediaTab.type);
            let itemsContainer = content;
            if (useSection) {
                const items = document.createElement('div');
                createRoot(() => {
                    Section({
                        noDelimiter: true,
                        class: 'hide',
                        ref: (ref) => {
                            content.append(mediaTab.hideOn = ref);
                        },
                        children: [items]
                    });
                });
                itemsContainer = items;
            }
            else if (mediaTab.type === 'media') {
                const grid = document.createElement('div');
                grid.classList.add('search-super-content-media-grid');
                content.append(grid);
                itemsContainer = grid;
            }
            this.tabsContainer.append(container);
            const { inputFilter } = mediaTab;
            if (inputFilter) {
                this.tabs[inputFilter] = itemsContainer;
            }
            mediaTab.contentTab = content;
            mediaTab.itemsTab = itemsContainer;
        }
        this.container.append(this.menuGradient = Tabs.MenuGradient({
            color: 'background',
            className: 'search-super-tabs-gradient'
        }), navScrollableContainer, this.tabsContainer);
        // * construct end
        this.searchGroupMedia = createSearchGroup({ type: 'messages' });
        // this.scrollable.onScrolledTop = () => {
        //   if(this.mediaTab.contentTab && this.canLoadMediaTab(this.mediaTab)/* && false */) {
        //     // this.log('onScrolledTop will load media');
        //     this.load(true, undefined, 'top');
        //   }
        // };
        this.scrollable.onScrolledBottom = () => {
            if (this.mediaTab.contentTab && this.canLoadMediaTab(this.mediaTab) /* && false */) {
                // this.log('onScrolledBottom will load media');
                this.load(true, undefined, 'bottom');
            }
        };
        // this.scroll.attachSentinels(undefined, 400);
        this.selectTab = horizontalMenu(this.tabsMenu, this.tabsContainer, (id, tabContent, animate) => {
            var _a, _b;
            if (this.prevTabId === id && !this.skipScroll) {
                this.scrollToStart();
                return;
            }
            const newMediaTab = this.mediaTabs[id];
            (_a = this.onChangeTab) === null || _a === void 0 ? void 0 : _a.call(this, newMediaTab);
            const fromMediaTab = this.mediaTab;
            this.mediaTab = newMediaTab;
            if (!supportsSharedMediaScrollDate(newMediaTab.type)) {
                (_b = this.scrollDateBadge) === null || _b === void 0 ? void 0 : _b.hide();
            }
            if (this.prevTabId !== -1 && animate) {
                this.onTransitionStart();
            }
            if (this.skipScroll) {
                this.skipScroll = false;
            }
            else {
                const offsetTop = this.container.offsetTop - (this.scrollOffset || 0);
                let scrollTop = this.scrollable.scrollPosition;
                if (scrollTop < offsetTop) {
                    this.scrollToStart();
                    scrollTop = offsetTop;
                }
                fromMediaTab.scroll = { scrollTop: scrollTop, scrollHeight: this.scrollable.scrollSize };
                if (newMediaTab.scroll === undefined) {
                    const rect = this.container.getBoundingClientRect();
                    const rect2 = this.container.parentElement.getBoundingClientRect();
                    const diff = rect.y - rect2.y;
                    if (scrollTop > diff) {
                        newMediaTab.scroll = { scrollTop: diff, scrollHeight: 0 };
                    }
                }
                if (newMediaTab.scroll) {
                    const diff = fromMediaTab.scroll.scrollTop - newMediaTab.scroll.scrollTop;
                    // console.log('what you gonna do', this.goingHard, diff);
                    // this.scrollable.scrollTop = scrollTop;
                    if (diff /*  && diff < 0 */) {
                        /* if(diff > -(fromMediaTab.contentTab.scrollHeight + this.nav.scrollHeight)) {
                          fromMediaTab.contentTab.style.transform = `translateY(${diff}px)`;
                          this.scrollable.scrollTop = scrollTop - diff;
                        } else { */
                        newMediaTab.contentTab.style.transform = `translateY(${diff}px)`;
                        // }
                    }
                }
            }
            /* if(this.prevTabId !== -1 && nav.offsetTop) {
              this.scrollable.scrollTop -= nav.offsetTop;
            } */
            /* this.log('setVirtualContainer', id, this.sharedMediaSelected, this.sharedMediaSelected.childElementCount);
            this.scroll.setVirtualContainer(this.sharedMediaSelected); */
            if (this.prevTabId !== -1 && !newMediaTab.itemsTab.childElementCount) { // quick brown fix
                // this.contentContainer.classList.remove('loaded');
                this.load(true);
            }
            this.prevTabId = id;
        }, () => {
            this.scrollable.onScroll();
            // console.log('what y', this.tabSelected.style.transform);
            if (this.mediaTab.scroll !== undefined) {
                this.mediaTab.contentTab.style.transform = '';
                this.scrollable.scrollPosition = this.mediaTab.scroll.scrollTop;
            }
            if (unlockScroll) {
                unlockScroll();
                unlockScroll = undefined;
            }
            this.onTransitionEnd();
        }, undefined, navScrollable, this.listenerSetter);
        attachClickEvent(this.tabsContainer, (e) => {
            if (this.selection.isSelecting) {
                cancelClickOrNextIfNotClick(e);
                this.selection.toggleByElement(findUpClassName(e.target, 'search-super-item'));
            }
        }, { capture: true, passive: false, listenerSetter: this.listenerSetter });
        const onMediaClick = (className, targetClassName, inputFilter, e) => __awaiter(this, void 0, void 0, function* () {
            const target = findUpClassName(e.target, className);
            if (!target)
                return;
            const mid = +target.dataset.mid;
            if (!mid) {
                this.log.warn('no messageId by click on target:', target);
                return;
            }
            const mediaSpoiler = target.querySelector('.media-spoiler-container');
            if (mediaSpoiler) {
                onMediaSpoilerClick({
                    event: e,
                    mediaSpoiler
                });
                return;
            }
            const peerId = target.dataset.peerId.toPeerId();
            const message = yield this.managers.appMessagesManager.getMessageByPeer(peerId, mid);
            if (!target.isConnected) {
                return;
            }
            const skipSensitive = this.isMessageSensitive(message);
            const targets = Array.from(this.tabs[inputFilter].querySelectorAll('.' + targetClassName)).map((el) => {
                const containerEl = findUpClassName(el, className);
                if (skipSensitive && hasSensitiveSpoiler(containerEl)) {
                    return;
                }
                return {
                    element: el,
                    mid: +containerEl.dataset.mid,
                    peerId: containerEl.dataset.peerId.toPeerId()
                };
            }).filter(Boolean);
            // const ids = Object.keys(this.mediaDivsByIds).map((k) => +k).sort((a, b) => a - b);
            const idx = targets.findIndex((item) => item.mid === mid && item.peerId === peerId);
            const mediaTab = this.mediaTabs.find((mediaTab) => mediaTab.inputFilter === inputFilter);
            new AppMediaViewer()
                .setSearchContext(this.copySearchContext(inputFilter, this.nextRates[mediaTab.type], skipSensitive))
                .openMedia({
                message,
                target: targets[idx].element,
                fromRight: 0,
                reverse: false,
                prevTargets: targets.slice(0, idx),
                nextTargets: targets.slice(idx + 1)
            });
        });
        const mediaTab = this.mediaTabsMap.get('media');
        (mediaTab === null || mediaTab === void 0 ? void 0 : mediaTab.itemsTab) && attachClickEvent(mediaTab.itemsTab, (e) => {
            if (this.mediaFilterStagingItemsTab)
                return;
            return onMediaClick('grid-item', 'grid-item', mediaTab.inputFilter, e);
        }, { listenerSetter: this.listenerSetter });
        this.tabs.inputMessagesFilterDocument && attachClickEvent(this.tabs.inputMessagesFilterDocument, onMediaClick.bind(null, 'document-with-thumb', 'media-container', 'inputMessagesFilterDocument'), { listenerSetter: this.listenerSetter });
        /* attachClickEvent(this.tabs.inputMessagesFilterUrl, (e) => {
          const target = e.target as HTMLElement;
          if(target.tagName === 'A') {
            return;
          }
    
          try {
            const a = findUpClassName(target, 'row').querySelector('.anchor-url:last-child') as HTMLAnchorElement;
            a.click();
          } catch(err) {}
        }); */
        this.mediaTab = this.mediaTabs[0];
        useHeavyAnimationCheck(() => {
            this.lazyLoadQueue.lock();
        }, () => {
            this.lazyLoadQueue.unlockAndRefresh(); // ! maybe not so efficient
        }, this.listenerSetter);
    }
    scrollToStart() {
        this.scrollable.scrollIntoViewNew({
            element: this.container,
            position: 'start',
            startCallback: this.scrollStartCallback,
            getElementPosition: this.scrollOffset ? ({ elementPosition }) => elementPosition - this.scrollOffset : undefined
        });
    }
    getFirstVisibleMediaTab() {
        return this.mediaTabs.find((mediaTab) => !mediaTab.menuTab.classList.contains('hide'));
    }
    setMainMediaTab(type) {
        this.mainMediaTabType = type;
        const ordered = orderMediaTabsByMain(this.mediaTabsDefaultOrder, type, (mediaTab) => !mediaTab.menuTab.classList.contains('hide'));
        if (ordered.every((mediaTab, index) => this.mediaTabs[index] === mediaTab)) {
            return;
        }
        this.mediaTabs.splice(0, this.mediaTabs.length, ...ordered);
        this.nav.append(...ordered.map((mediaTab) => mediaTab.menuTab));
        this.tabsContainer.append(...ordered.map((mediaTab) => mediaTab.contentTab.parentElement));
        if (this.prevTabId !== -1) {
            this.prevTabId = this.mediaTabs.indexOf(this.mediaTab);
        }
    }
    setCounter(type, count) {
        var _a, _b;
        this.counters[type] = count;
        if (type === 'media') {
            const inputFilter = (_a = this.mediaTabsMap.get('media')) === null || _a === void 0 ? void 0 : _a.inputFilter;
            if (inputFilter === 'inputMessagesFilterPhotos') {
                this.setMediaCounters({ photos: count });
            }
            else if (inputFilter === 'inputMessagesFilterVideo') {
                this.setMediaCounters({ videos: count });
            }
        }
        (_b = this.onLengthChange) === null || _b === void 0 ? void 0 : _b.call(this, type, count);
    }
    setMediaCounters(counters) {
        var _a;
        Object.assign(this.mediaCounters, counters);
        ++this.mediaCountersVersion;
        const { photos, videos } = this.mediaCounters;
        if (photos === undefined || videos === undefined) {
            return;
        }
        (_a = this.onMediaCountersChange) === null || _a === void 0 ? void 0 : _a.call(this, { photos, videos });
    }
    updateMediaCountersByMessage(message, difference) {
        const key = this.filterMessagesByType([message], 'inputMessagesFilterPhotos').length ?
            'photos' :
            this.filterMessagesByType([message], 'inputMessagesFilterVideo').length ? 'videos' : undefined;
        if (!key || this.mediaCounters[key] === undefined) {
            return;
        }
        this.setMediaCounters({
            [key]: Math.max(0, this.mediaCounters[key] + difference)
        });
    }
    refreshMediaCounters() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b;
            const refreshId = ++this.mediaCountersRefreshId;
            const version = this.mediaCountersVersion;
            const middleware = this.middleware.get();
            try {
                const counters = yield this.getSearchCounters([{
                        _: 'inputMessagesFilterPhotos'
                    }, {
                        _: 'inputMessagesFilterVideo'
                    }], false);
                if (refreshId !== this.mediaCountersRefreshId ||
                    version !== this.mediaCountersVersion ||
                    !middleware()) {
                    return;
                }
                const photos = (_a = counters.find((counter) => counter.filter._ === 'inputMessagesFilterPhotos')) === null || _a === void 0 ? void 0 : _a.count;
                const videos = (_b = counters.find((counter) => counter.filter._ === 'inputMessagesFilterVideo')) === null || _b === void 0 ? void 0 : _b.count;
                this.setMediaCounters({ photos, videos });
            }
            catch (err) {
                this.log.error('refresh media counters error:', err);
            }
        });
    }
    setMediaInputFilter(inputFilter) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b;
            const changeId = ++this.mediaFilterChangeId;
            const wasChanging = !!this.mediaFilterCommittedState;
            yield this.loadPromises.media;
            const mediaTab = this.mediaTabsMap.get('media');
            if (!mediaTab || changeId !== this.mediaFilterChangeId) {
                return;
            }
            const committedInputFilter = (_a = this.mediaFilterCommittedInputFilter) !== null && _a !== void 0 ? _a : (this.mediaFilterCommittedInputFilter = mediaTab.inputFilter);
            if (!wasChanging && committedInputFilter === inputFilter) {
                return;
            }
            const itemsTab = mediaTab.itemsTab;
            (_b = this.mediaFilterCommittedState) !== null && _b !== void 0 ? _b : (this.mediaFilterCommittedState = {
                inputFilter: committedInputFilter,
                loaded: this.loaded.media,
                nextRate: this.nextRates.media,
                counter: this.counters.media,
                scroll: mediaTab.scroll
            });
            if (inputFilter === committedInputFilter || this.mediaTab !== mediaTab) {
                this.restoreCommittedMediaFilterState(mediaTab, itemsTab);
                return committedInputFilter;
            }
            const stagingItemsTab = itemsTab.cloneNode(false);
            this.mediaFilterStagingItemsTab = stagingItemsTab;
            mediaTab.inputFilter = inputFilter;
            this.tabs[inputFilter] = stagingItemsTab;
            this.searchContext.inputFilter = { _: inputFilter };
            this.historyStorage[inputFilter] = [];
            this.usedFromHistory[inputFilter] = -1;
            this.loaded.media = false;
            this.nextRates.media = 0;
            delete this.counters.media;
            mediaTab.scroll = undefined;
            let loadResult;
            try {
                loadResult = yield this.load(true);
            }
            catch (err) {
                this.log.error('media filter load error:', err);
            }
            if (changeId !== this.mediaFilterChangeId) {
                this.discardMediaFilterStagingItemsTab(stagingItemsTab);
                return;
            }
            if (!Array.isArray(loadResult) || typeof loadResult[0] !== 'number') {
                this.discardMediaFilterStagingItemsTab(stagingItemsTab);
                this.restoreCommittedMediaFilterState(mediaTab, itemsTab);
                return committedInputFilter;
            }
            yield new Promise((resolve) => fastRaf(() => {
                if (changeId !== this.mediaFilterChangeId) {
                    this.discardMediaFilterStagingItemsTab(stagingItemsTab);
                    resolve();
                    return;
                }
                this.removeFromLazyLoadQueue(itemsTab);
                itemsTab.replaceChildren(...Array.from(stagingItemsTab.children));
                this.tabs[inputFilter] = itemsTab;
                this.mediaFilterCommittedInputFilter = inputFilter;
                this.mediaFilterCommittedState = undefined;
                const parent = mediaTab.contentTab.parentElement;
                Array.from(parent.children).slice(1).forEach((element) => element.remove());
                if (!itemsTab.childElementCount) {
                    parent.append(this.createNothingFoundElement());
                }
                if (this.mediaTab === mediaTab) {
                    this.scrollToStart();
                }
                this.lazyLoadQueue.refresh();
                this.mediaFilterStagingItemsTab = undefined;
                resolve();
            }));
        });
    }
    restoreCommittedMediaFilterState(mediaTab, itemsTab) {
        const state = this.mediaFilterCommittedState;
        if (!state) {
            return;
        }
        const pendingInputFilter = mediaTab.inputFilter;
        if (pendingInputFilter !== state.inputFilter && this.tabs[pendingInputFilter] !== itemsTab) {
            delete this.tabs[pendingInputFilter];
        }
        mediaTab.inputFilter = state.inputFilter;
        mediaTab.scroll = state.scroll;
        this.tabs[state.inputFilter] = itemsTab;
        this.searchContext.inputFilter = { _: state.inputFilter };
        this.loaded.media = state.loaded;
        this.nextRates.media = state.nextRate;
        this.counters.media = state.counter;
        this.mediaFilterCommittedInputFilter = state.inputFilter;
        this.mediaFilterCommittedState = undefined;
    }
    discardMediaFilterStagingItemsTab(itemsTab) {
        this.removeFromLazyLoadQueue(itemsTab);
        if (this.mediaFilterStagingItemsTab === itemsTab) {
            this.mediaFilterStagingItemsTab = undefined;
        }
    }
    removeFromLazyLoadQueue(container) {
        Array.from(container.children).forEach((element) => {
            this.lazyLoadQueue.delete({ div: element });
        });
    }
    createNothingFoundElement() {
        const div = document.createElement('div');
        div.append(i18n('Chat.Search.NothingFound'));
        div.classList.add('position-center', 'text-center', 'content-empty', 'no-select');
        return div;
    }
    filterMessagesByType(messages, type) {
        return filterMessagesByInputFilter({ inputFilter: type, messages: messages, limit: messages.length });
    }
    processEmptyFilter(_a) {
        return __awaiter(this, arguments, void 0, function* ({ message, searchGroup, mediaTab }) {
            const isSaved = mediaTab.type === 'saved';
            let peerId = message.peerId;
            if (isSaved) {
                peerId = message.fromId;
            }
            peerId = (yield this.managers.appPeersManager.getPeerMigratedTo(peerId)) || peerId;
            const middleware = this.middleware.get();
            const loadPromises = [];
            const dialogElement = appDialogsManager.addDialogNew({
                dontSetActive: true,
                peerId,
                container: (searchGroup === null || searchGroup === void 0 ? void 0 : searchGroup.list) || false,
                avatarSize: 'bigger',
                loadPromises,
                wrapOptions: {
                    middleware
                },
                withStories: true,
                meAsSaved: !isSaved,
                autonomous: isSaved,
                fromName: !peerId ? getFwdFromName(message.fwd_from) : undefined
            });
            const setLastMessagePromise = appDialogsManager.setLastMessageN({
                dialog: {
                    _: 'dialog',
                    peerId
                },
                lastMessage: message,
                dialogElement,
                highlightWord: this.searchContext.query,
                noForwardIcon: isSaved
            });
            loadPromises.push(setLastMessagePromise);
            return Promise.all(loadPromises).then(() => {
                if (searchGroup) {
                    return;
                }
                return { element: dialogElement.container, message };
            });
        });
    }
    processPhotoVideoFilter(_a) {
        return __awaiter(this, arguments, void 0, function* ({ message, promises, middleware }) {
            const media = getMediaFromMessage(message, true);
            const div = document.createElement('div');
            div.classList.add('grid-item');
            // this.log(message, photo);
            let wrapped;
            const size = choosePhotoSize(media, 200, 200);
            if (media._ !== 'photo') {
                wrapped = (yield wrapVideo({
                    doc: media,
                    message,
                    container: div,
                    boxWidth: 0,
                    boxHeight: 0,
                    lazyLoadQueue: this.lazyLoadQueue,
                    middleware,
                    onlyPreview: true,
                    withoutPreloader: true,
                    noPlayButton: true,
                    photoSize: size
                })).thumb;
            }
            else {
                wrapped = yield wrapPhoto({
                    photo: media,
                    message,
                    container: div,
                    boxWidth: 0,
                    boxHeight: 0,
                    lazyLoadQueue: this.lazyLoadQueue,
                    middleware,
                    withoutPreloader: true,
                    noBlur: true,
                    size
                });
            }
            const sensitive = this.isMessageSensitive(message);
            if (message.media.pFlags.spoiler || sensitive) {
                const mediaSpoiler = yield wrapMediaSpoiler({
                    animationGroup: 'chat',
                    media,
                    middleware,
                    sensitive,
                    width: 140,
                    height: 140,
                    multiply: 0.3
                });
                div.append(mediaSpoiler);
            }
            [
                wrapped.images.thumb,
                wrapped.images.full
            ].filter(Boolean).forEach((image) => {
                image.classList.add('grid-item-media');
            });
            promises.push(wrapped.loadPromises.thumb);
            return { element: div, message };
        });
    }
    processDocumentFilter(_a) {
        return __awaiter(this, arguments, void 0, function* ({ message, inputFilter, middleware }) {
            const document = getMediaFromMessage(message, true);
            const showSender = this.showSender || ['voice', 'round'].includes(document.type);
            const div = yield wrapDocument({
                message,
                middleware,
                withTime: !showSender,
                fontWeight: 400,
                voiceAsMusic: true,
                showSender,
                searchContext: this.copySearchContext(inputFilter, this.nextRates.files, false),
                lazyLoadQueue: this.lazyLoadQueue,
                autoDownloadSize: 0,
                getSize: () => 320
            });
            if (['audio', 'voice', 'round'].includes(document.type)) {
                div.classList.add('audio-48');
            }
            return { message, element: div };
        });
    }
    processUrlFilter(_a) {
        return __awaiter(this, arguments, void 0, function* ({ message, promises, middleware }) {
            var _b;
            let webPage = (_b = message.media) === null || _b === void 0 ? void 0 : _b.webpage;
            if (!webPage) {
                const entity = message.totalEntities ? message.totalEntities.find((e) => e._ === 'messageEntityUrl' || e._ === 'messageEntityTextUrl') : null;
                let url, display_url, sliced;
                if (!entity) {
                    const match = matchUrl(message.message);
                    if (!match) {
                        return;
                    }
                    url = match[0];
                }
                else {
                    sliced = message.message.slice(entity.offset, entity.offset + entity.length);
                }
                if ((entity === null || entity === void 0 ? void 0 : entity._) === 'messageEntityTextUrl') {
                    url = entity.url;
                    // display_url = sliced;
                }
                else {
                    url = url || sliced;
                }
                display_url = url;
                const same = message.message === url;
                if (!url.match(/^(ftp|http|https):\/\//)) {
                    display_url = 'https://' + url;
                    url = url.includes('@') ? url : 'https://' + url;
                }
                display_url = new URL(display_url).hostname;
                webPage = {
                    _: 'webPage',
                    pFlags: {},
                    url,
                    display_url,
                    id: '',
                    hash: 0
                };
                if (!same) {
                    webPage.description = message.message;
                }
            }
            if (webPage._ === 'webPageEmpty') {
                return;
            }
            const previewDiv = document.createElement('div');
            previewDiv.classList.add('preview');
            // this.log('wrapping webpage', webpage);
            if (webPage.photo) {
                const res = wrapPhoto({
                    container: previewDiv,
                    message: null,
                    photo: webPage.photo,
                    boxWidth: 0,
                    boxHeight: 0,
                    withoutPreloader: true,
                    lazyLoadQueue: this.lazyLoadQueue,
                    middleware,
                    size: choosePhotoSize(webPage.photo, 60, 60, false),
                    loadPromises: promises,
                    noBlur: true
                });
            }
            else {
                previewDiv.classList.add('empty');
                setInnerHTML(previewDiv, wrapAbbreviation(webPage.title || webPage.display_url || webPage.description || webPage.url, true));
            }
            const title = wrapWebPageTitle(webPage);
            const subtitleFragment = wrapWebPageDescription(webPage);
            const aFragment = htmlToDocumentFragment(wrapRichText(webPage.url || ''));
            const a = aFragment.firstElementChild;
            const aIsAnchor = a instanceof HTMLAnchorElement;
            if (aIsAnchor) {
                try { // can have 'URIError: URI malformed'
                    a.innerText = decodeURIComponent(a.href);
                }
                catch (err) {
                }
            }
            if (subtitleFragment.firstChild) {
                subtitleFragment.append('\n');
            }
            subtitleFragment.append(a);
            if (this.showSender) {
                subtitleFragment.append('\n', yield wrapSenderToPeer(message));
            }
            if (!title.textContent) {
                // title = new URL(webpage.url).hostname;
                title.append(wrapPlainText(webPage.display_url.split('/', 1)[0]));
            }
            const row = new Row({
                title,
                titleRight: wrapSentTime(message),
                subtitle: subtitleFragment,
                havePadding: true,
                clickable: true,
                noRipple: true,
                asLink: aIsAnchor
            });
            if (aIsAnchor) {
                row.container.href = a.href;
                const onClick = a.getAttribute('onclick');
                onClick && row.container.setAttribute('onclick', onClick);
                if (a.target === '_blank') {
                    setBlankToAnchor(row.container);
                }
            }
            row.applyMediaElement(previewDiv, 'big');
            if (row.container.innerText.trim().length) {
                return { message, element: row.container };
            }
        });
    }
    performSearchResult(_a) {
        return __awaiter(this, arguments, void 0, function* ({ messages, mediaTab, canAnimateIn = false, append = true }) {
            var _b;
            const elemsToAppend = [];
            const sharedMediaDiv = mediaTab.contentTab;
            const promises = [];
            const middleware = this.middleware.get();
            const isSaved = mediaTab.type === 'saved';
            let inputFilter = mediaTab.inputFilter;
            yield getHeavyAnimationPromise();
            let searchGroup;
            if (inputFilter === 'inputMessagesFilterPhotoVideo' && !!this.searchContext.query.trim()) {
                inputFilter = 'inputMessagesFilterEmpty';
                searchGroup = this.searchGroupMedia;
                sharedMediaDiv.append(searchGroup.container);
            }
            else if (inputFilter === 'inputMessagesFilterEmpty' && !isSaved) {
                searchGroup = this.searchGroups.messages;
            }
            if (canAnimateIn && liteMode.isAvailable('animations') && (searchGroup === null || searchGroup === void 0 ? void 0 : searchGroup.container)) {
                searchGroup.container.classList.add('is-hidden');
                setTimeout(() => SetTransition({
                    element: searchGroup.container,
                    className: 'is-visible',
                    forwards: true,
                    duration: 250,
                    onTransitionEnd: () => {
                        searchGroup.container.classList.remove('is-hidden');
                        searchGroup.container.classList.remove('is-visible');
                    }
                }), 100); // doesn't properly animate without it, even useRafs don't really help
            }
            const options = {
                elemsToAppend,
                inputFilter,
                message: undefined,
                middleware,
                promises,
                searchGroup,
                mediaTab
            };
            let processCallback;
            // https://core.telegram.org/type/MessagesFilter
            switch (inputFilter) {
                case 'inputMessagesFilterEmpty': {
                    processCallback = this.processEmptyFilter;
                    break;
                }
                case 'inputMessagesFilterPhotos':
                case 'inputMessagesFilterPhotoVideo':
                case 'inputMessagesFilterVideo': {
                    processCallback = this.processPhotoVideoFilter;
                    break;
                }
                case 'inputMessagesFilterVoice':
                case 'inputMessagesFilterRoundVoice':
                case 'inputMessagesFilterMusic':
                case 'inputMessagesFilterDocument': {
                    processCallback = this.processDocumentFilter;
                    break;
                }
                case 'inputMessagesFilterUrl': {
                    processCallback = this.processUrlFilter;
                    break;
                }
                default:
                    // this.log.warn('death is my friend', messages);
                    break;
            }
            if (processCallback) {
                processCallback = processCallback.bind(this);
                const results = messages.map((message) => __awaiter(this, void 0, void 0, function* () {
                    try {
                        options.message = message;
                        return yield processCallback(options);
                    }
                    catch (err) {
                        this.log.error('error rendering filter', inputFilter, options, message, err);
                    }
                }));
                const awaited = (yield Promise.all(results)).filter(Boolean);
                elemsToAppend.push(...awaited);
            }
            const showSearchGroupAnyway = mediaTab.type === 'chats' && searchGroup.createPlaceholder;
            if (searchGroup && (searchGroup.list.childElementCount || showSearchGroupAnyway)) {
                searchGroup.setActive();
                if (!((_b = searchGroup.list) === null || _b === void 0 ? void 0 : _b.childElementCount) && searchGroup.createPlaceholder)
                    searchGroup.addPlaceholder(searchGroup.createPlaceholder());
            }
            if (this.loadMutex) {
                promises.push(this.loadMutex);
            }
            if (promises.length) {
                yield Promise.all(promises);
                if (!middleware()) {
                    // this.log.warn('peer changed');
                    return 0;
                }
            }
            const length = elemsToAppend.length;
            if (length) {
                const method = append ? 'append' : 'prepend';
                const threadId = isSaved ? this.searchContext.peerId : undefined;
                const container = this.tabs[inputFilter];
                elemsToAppend.forEach((details) => {
                    var _a;
                    const { element, message } = details;
                    if (!message) {
                        debugger;
                    }
                    element.classList.add('search-super-item');
                    element.dataset.mid = '' + message.mid;
                    element.dataset.peerId = '' + message.peerId;
                    element.dataset.timestamp = '' + message.date;
                    threadId && (element.dataset.threadId = '' + threadId);
                    container[method](element);
                    if ((_a = this.selection) === null || _a === void 0 ? void 0 : _a.isSelecting) {
                        this.selection.toggleElementCheckbox(element, true);
                    }
                });
                if (isSaved) {
                    let chatlist = sharedMediaDiv.querySelector('.chatlist');
                    if (!chatlist) {
                        chatlist = appDialogsManager.createChatList({ new: true });
                        container.append(chatlist);
                        appDialogsManager.setListClickListener({
                            list: chatlist,
                            onFound: (el) => {
                                if (this.selection.isSelecting) {
                                    return false;
                                }
                            },
                            withContext: undefined,
                            autonomous: true,
                            openInner: true
                        });
                    }
                }
            }
            // if(type !== 'inputMessagesFilterEmpty') {
            this.afterPerforming(inputFilter === 'inputMessagesFilterEmpty' ? 1 : length, mediaTab);
            // }
            return length;
        });
    }
    afterPerforming(length, mediaTab) {
        const contentTab = mediaTab.contentTab;
        if (!contentTab) {
            return;
        }
        if (mediaTab.type === 'media' && this.mediaFilterStagingItemsTab) {
            return;
        }
        if (mediaTab.hideOn) {
            mediaTab.hideOn.classList.remove('hide');
        }
        const parent = contentTab.parentElement;
        Array.from(parent.children).slice(1).forEach((child) => {
            child.remove();
        });
        // this.contentContainer.classList.add('loaded');
        if (!length && !mediaTab.itemsTab.childElementCount) {
            parent.append(this.createNothingFoundElement());
        }
    }
    loadChats() {
        const renderedPeerIds = new Set();
        const middleware = this.middleware.get();
        for (const i in this.searchGroups) {
            const group = this.searchGroups[i];
            group.clear();
            this.tabs.inputMessagesFilterEmpty.append(group.container);
        }
        const query = this.searchContext.query;
        if (query && !this.searchContext.peerId && !this.searchContext.communityId) {
            const addDialogSubtitle = (dom, peerId) => __awaiter(this, void 0, void 0, function* () {
                const peer = yield this.managers.appPeersManager.getPeer(peerId);
                if (peerId === rootScope.myId) {
                    dom.lastMessageSpan.append(i18n('Presence.YourChat'));
                }
                else {
                    let username = yield this.managers.appPeersManager.getPeerUsername(peerId);
                    if (!username) {
                        const user = yield this.managers.appUsersManager.getUser(peerId);
                        if (user === null || user === void 0 ? void 0 : user.phone) {
                            username = '+' + formatPhoneNumber(user.phone).formatted;
                        }
                    }
                    else {
                        username = '@' + username;
                    }
                    // if(query) {
                    //   const regExp = new RegExp(`(${escapeRegExp(query)}|${escapeRegExp(cleanSearchText(query))})`, 'gi');
                    //   dom.titleSpan.innerHTML = dom.titleSpan.innerHTML.replace(regExp, '<i>$1</i>');
                    // }
                    const toJoin = [
                        username
                    ];
                    if ( /* showMembersCount &&  */(peer.participants_count || peer.participants)) {
                        toJoin.push(yield getChatMembersString(peerId.toChatId()));
                    }
                    dom.lastMessageSpan.append(...join(toJoin.filter(Boolean), false));
                }
            });
            const setResults = (results, group, showMembersCount = false) => {
                results.map((peerId) => {
                    if (renderedPeerIds.has(peerId)) {
                        return;
                    }
                    renderedPeerIds.add(peerId);
                    const { dom } = appDialogsManager.addDialogNew({
                        peerId: peerId,
                        container: group.list,
                        avatarSize: 'abitbigger',
                        autonomous: group.autonomous,
                        wrapOptions: {
                            middleware
                        },
                        withStories: true
                    });
                    return { dom, peerId };
                }).filter(Boolean).forEach((_a) => __awaiter(this, [_a], void 0, function* ({ dom, peerId }) { return addDialogSubtitle(dom, peerId); }));
                group.toggle();
            };
            const onLoad = (arg) => {
                if (!middleware()) {
                    return;
                }
                // this.loadedContacts = true;
                return arg;
            };
            return Promise.all([
                this.managers.appUsersManager.getContactsPeerIds(query, true, undefined, 10)
                    .then(onLoad)
                    .then((contacts) => {
                    if (contacts) {
                        setResults(contacts, this.searchGroups.contacts, true);
                    }
                }),
                this.managers.appChatsManager.getSponsoredPeers(query)
                    .then(onLoad)
                    .then((peers) => {
                    if (!(peers === null || peers === void 0 ? void 0 : peers.length))
                        return;
                    for (const peer of peers.reverse()) {
                        const { dom } = appDialogsManager.addDialogNew({
                            peerId: peer.peer,
                            container: this.searchGroups.globalContacts.list,
                            append: false,
                            avatarSize: 'abitbigger',
                            autonomous: this.searchGroups.globalContacts.autonomous,
                            wrapOptions: {
                                middleware
                            }
                        });
                        dom.containerEl.dataset.sponsored = 'true';
                        const chip = ButtonMenuToggle({
                            listenerSetter: this.listenerSetter,
                            appendTo: getOverlayRoot(),
                            buttons: getSponsoredMessageButtons({
                                message: peer,
                                handleReportAd: () => {
                                    showAdReport(peer);
                                }
                            }),
                            onOpen: (e, element) => {
                                // position menu
                                const rect = chip.getBoundingClientRect();
                                const bodyRect = getOverlayRoot().getBoundingClientRect();
                                element.style.right = `${bodyRect.width - (rect.left + rect.width)}px`;
                                element.style.top = `${rect.top + rect.height + 8}px`;
                            },
                            direction: 'bottom-left'
                        });
                        chip.classList.add('sponsored-peer-chip');
                        chip.replaceChildren(i18n('SponsoredMessageAd'), Icon('more'));
                        dom.lastTimeSpan.appendChild(chip);
                        addDialogSubtitle(dom, peer.peer);
                    }
                }),
                this.managers.appUsersManager.searchContacts(query, 20)
                    .then(onLoad)
                    .then((contacts) => {
                    if (contacts) {
                        setResults(contacts.my_results, this.searchGroups.contacts, true);
                        setResults(contacts.results /* .concat(contacts.results, contacts.results, contacts.results) */, this.searchGroups.globalContacts);
                        this.searchGroups.globalContacts.container.classList.add('is-short');
                        if (this.searchGroups.globalContacts.nameEl.lastElementChild !== this.searchGroups.globalContacts.nameEl.firstElementChild) {
                            this.searchGroups.globalContacts.nameEl.lastElementChild.remove();
                        }
                        if (this.searchGroups.globalContacts.list.childElementCount > 3) {
                            this.searchGroups.globalContacts.needShowMoreButton('is-short');
                        }
                    }
                }),
                this.managers.dialogsStorage.getDialogs({ query, offsetIndex: 0, limit: 20, filterId: 0 })
                    .then(onLoad)
                    .then((value) => {
                    if (value) {
                        setResults(value.dialogs.map((d) => d.peerId), this.searchGroups.contacts, true);
                    }
                })
            ]);
        }
        else if (!this.searchContext.peerId && !this.searchContext.communityId && !this.searchContext.minDate) {
            const [appState] = useAppState();
            const renderRecentSearch = (setActive = true) => {
                if (!middleware()) {
                    return;
                }
                this.searchGroups.recent.list.replaceChildren();
                createRoot((dispose) => {
                    middleware.onClean(dispose);
                    const arr = For({
                        each: appState.recentSearch,
                        children: (peerId) => {
                            const middlewareHelper = createMiddleware();
                            const { dom } = appDialogsManager.addDialogNew({
                                peerId: peerId,
                                container: false,
                                meAsSaved: true,
                                avatarSize: 'abitbigger',
                                autonomous: true,
                                wrapOptions: {
                                    middleware: middlewareHelper.get()
                                },
                                withStories: true
                            });
                            (() => __awaiter(this, void 0, void 0, function* () {
                                dom.lastMessageSpan.append(yield (peerId.isUser() ?
                                    Promise.resolve(getUserStatusString(yield this.managers.appUsersManager.getUser(peerId.toUserId()))) :
                                    getChatMembersString(peerId.toChatId())));
                            }))();
                            return dom.containerEl;
                        }
                    });
                    const elements = children(() => arr);
                    createEffect(() => {
                        this.searchGroups.recent.list.replaceChildren(...elements.toArray());
                    });
                    createEffect(() => {
                        if (!appState.recentSearch.length) {
                            this.searchGroups.recent.clear();
                        }
                        else if (setActive) {
                            this.searchGroups.recent.setActive();
                        }
                    });
                });
            };
            return Promise.all([
                createTopPeersList({
                    middleware,
                    onFound: close,
                    group: this.searchGroups.people,
                    modifyPeers: (peers) => {
                        peers = peers.slice(0, 15);
                        const idx = peers.findIndex((peer) => peer.id === rootScope.myId);
                        if (idx !== -1) {
                            peers = peers.slice();
                            peers.splice(idx, 1);
                        }
                        return peers;
                    }
                }).promise,
                renderRecentSearch()
            ]);
        }
        else
            return Promise.resolve();
    }
    loadMembers(_a) {
        return __awaiter(this, arguments, void 0, function* ({ mediaTab }) {
            const chatId = mediaTab.type === 'members' ? this.searchContext.peerId.toChatId() : undefined;
            const userId = mediaTab.type === 'groups' ? this.searchContext.peerId.toUserId() : undefined;
            const middleware = this.middleware.get();
            let promise;
            const renderParticipants = (participants) => __awaiter(this, void 0, void 0, function* () {
                if (this.loadMutex) {
                    yield this.loadMutex;
                    if (!middleware()) {
                        return;
                    }
                }
                let membersList = this.membersList, membersParticipantMap = this.membersParticipantMap, membersMiddlewareHelper = this.membersMiddlewareHelper;
                if (!membersList) {
                    membersParticipantMap = this.membersParticipantMap = new Map();
                    membersMiddlewareHelper = this.membersMiddlewareHelper = getMiddleware();
                    membersList = this.membersList = new SortedUserList({
                        lazyLoadQueue: this.lazyLoadQueue,
                        rippleEnabled: false,
                        managers: this.managers,
                        middleware
                    });
                    attachClickEvent(membersList.list, (e) => {
                        if (findUpClassName(e.target, 'has-stories')) {
                            return;
                        }
                        const li = findUpTag(e.target, DIALOG_LIST_ELEMENT_TAG);
                        if (!li) {
                            return;
                        }
                        const peerId = li.dataset.peerId.toPeerId();
                        let promise = Promise.resolve();
                        if (this.slider === appSidebarRight && mediaSizes.isMobile) {
                            promise = this.slider.toggleSidebar(false);
                        }
                        promise.then(() => {
                            appImManager.setInnerPeer({ peerId });
                        });
                    });
                    mediaTab.itemsTab.append(membersList.list);
                    this.afterPerforming(1, mediaTab);
                    if (chatId) {
                        const middleware = membersMiddlewareHelper.get();
                        createParticipantContextMenu({
                            chatId,
                            listenTo: membersList.list,
                            participants: this.membersParticipantMap,
                            slider: this.slider,
                            middleware
                        });
                        const deleteByPeerId = (peerId) => {
                            membersList.ranks.delete(peerId);
                            membersList.delete(peerId);
                            membersParticipantMap.delete(peerId);
                            this.setCounter(mediaTab.type, this.counters[mediaTab.type] - 1);
                        };
                        const renderParticipant = (participant) => {
                            renderParticipants([participant]);
                            this.setCounter(mediaTab.type, this.counters[mediaTab.type] + 1);
                        };
                        if (apiManagerProxy.getChat(chatId)._ === 'chat') {
                            const onChatFullUpdate = (_chatId) => __awaiter(this, void 0, void 0, function* () {
                                if (chatId !== _chatId) {
                                    return;
                                }
                                const chatFull = yield this.managers.appProfileManager.getChatFull(chatId);
                                if (!middleware()) {
                                    return;
                                }
                                const participants = chatFull.participants;
                                const processedPeerIds = new Set();
                                for (const participant of participants.participants) {
                                    const peerId = participant.user_id.toPeerId(false);
                                    processedPeerIds.add(peerId);
                                    renderParticipant(participant);
                                }
                                membersParticipantMap.forEach((participant, peerId) => {
                                    if (!processedPeerIds.has(peerId)) {
                                        deleteByPeerId(peerId);
                                    }
                                });
                            });
                            rootScope.addEventListener('chat_full_update', onChatFullUpdate);
                            middleware.onClean(() => {
                                rootScope.removeEventListener('chat_full_update', onChatFullUpdate);
                            });
                        }
                        else {
                            const onParticipantUpdate = (update) => {
                                var _a;
                                if (chatId !== update.channel_id) {
                                    return;
                                }
                                const peerId = getParticipantPeerId(update.prev_participant || update.new_participant);
                                const wasRendered = membersList.has(peerId);
                                if (wasRendered || ((_a = update.new_participant.pFlags) === null || _a === void 0 ? void 0 : _a.left)) {
                                    deleteByPeerId(peerId);
                                }
                                if ((!update.prev_participant || wasRendered) && update.new_participant) {
                                    renderParticipant(update.new_participant);
                                }
                            };
                            rootScope.addEventListener('chat_participant', onParticipantUpdate);
                            middleware.onClean(() => {
                                rootScope.removeEventListener('chat_participant', onParticipantUpdate);
                            });
                        }
                    }
                }
                const peerIds = participants.map((participant) => {
                    const peerId = userId ? participant.id.toPeerId(true) : getParticipantPeerId(participant);
                    if (chatId ? peerId.isAnyChat() : peerId.isUser()) {
                        return;
                    }
                    return {
                        peerId,
                        rank: getParticipantRank(participant),
                        participant
                    };
                }).filter(Boolean);
                const filtered = yield filterAsync(peerIds, (_a) => __awaiter(this, [_a], void 0, function* ({ peerId }) {
                    const peer = yield this.managers.appPeersManager.getPeer(peerId);
                    if (!middleware()) {
                        return false;
                    }
                    if (!peer || peer.pFlags.deleted) {
                        return false;
                    }
                    return true;
                }));
                for (const { peerId, rank, participant } of filtered) {
                    if (rank) {
                        membersList.ranks.set(peerId, rank);
                    }
                    else {
                        membersList.ranks.delete(peerId);
                    }
                    membersParticipantMap.set(peerId, participant);
                    if (membersList.has(peerId)) {
                        membersList.update(peerId);
                    }
                    else {
                        membersList.add(peerId);
                    }
                }
            });
            if (userId) {
                const LOAD_COUNT = !this.membersList ? 50 : 200;
                promise = this.managers.appUsersManager.getCommonChats(userId, LOAD_COUNT, this.nextRates[mediaTab.type]).then((messagesChats) => {
                    var _a;
                    if (!middleware()) {
                        return;
                    }
                    const count = (_a = messagesChats.count) !== null && _a !== void 0 ? _a : messagesChats.chats.length;
                    if (!this.counters[mediaTab.type]) {
                        this.setCounter(mediaTab.type, count);
                    }
                    // const list = mediaTab.contentTab.firstElementChild as HTMLUListElement;
                    const lastChat = messagesChats.chats[messagesChats.chats.length - 1];
                    this.nextRates[mediaTab.type] = lastChat === null || lastChat === void 0 ? void 0 : lastChat.id;
                    if (messagesChats.chats.length < LOAD_COUNT) {
                        this.loaded[mediaTab.type] = true;
                    }
                    return renderParticipants(messagesChats.chats);
                });
            }
            else if (yield this.managers.appChatsManager.isChannel(chatId)) {
                const LOAD_COUNT = !this.membersList ? 50 : 200;
                promise = this.managers.appProfileManager.getChannelParticipants({
                    id: chatId,
                    limit: LOAD_COUNT,
                    offset: this.nextRates[mediaTab.type]
                }).then((participants) => {
                    if (!middleware()) {
                        return;
                    }
                    const list = mediaTab.itemsTab.firstElementChild;
                    this.nextRates[mediaTab.type] = (list ? list.childElementCount : 0) + participants.participants.length;
                    if (participants.participants.length < LOAD_COUNT) {
                        this.loaded[mediaTab.type] = true;
                    }
                    this.setCounter(mediaTab.type, participants.count);
                    return renderParticipants(participants.participants);
                });
            }
            else {
                promise = this.managers.appProfileManager.getChatFull(chatId).then((chatFull) => {
                    if (!middleware()) {
                        return;
                    }
                    // console.log('anymore', chatFull);
                    this.loaded[mediaTab.type] = true;
                    const participants = chatFull.participants;
                    if (participants._ === 'chatParticipantsForbidden') {
                        return;
                    }
                    this.setCounter(mediaTab.type, participants.participants.length);
                    return renderParticipants(participants.participants);
                });
            }
            return promise;
        });
    }
    loadStories({ mediaTab }) {
        if (this.storiesActions) {
            return this.storiesActions.load();
        }
        const middleware = this.middleware.get();
        const promise = deferredPromise();
        createRoot((dispose) => {
            middleware.onClean(() => {
                this.storiesActions = undefined;
                this.storiesSetAlbum = undefined;
                dispose();
                promise.reject();
            });
            const { render: storiesList, actions, setAlbum } = StoriesProfileList({
                peerId: this.searchContext.peerId,
                pinned: !this.storiesArchive,
                archive: this.storiesArchive,
                scrollable: this.scrollable,
                listenerSetter: this.listenerSetter,
                withSelection: true,
                selectionMount: this.navScrollableContainer,
                onReady: () => {
                    promise.resolve();
                    mediaTab.contentTab.append(getFirstChild(storiesList, v => v instanceof Element));
                    this.afterPerforming(1, mediaTab);
                },
                onLoad: (loaded) => {
                    this.loaded[mediaTab.type] = loaded;
                },
                onCountChange: (length) => {
                    this.setCounter(mediaTab.type, length);
                }
            });
            this.storiesActions = actions;
            this.storiesSetAlbum = setAlbum;
            this.storiesActions.load();
        });
        return promise;
    }
    loadSimilarChannels(_a) {
        return __awaiter(this, arguments, void 0, function* ({ mediaTab }) {
            const middlewareHelper = this.middleware.get().create();
            const renderChats = (chats, middleware) => __awaiter(this, void 0, void 0, function* () {
                const chatlist = appDialogsManager.createChatList({ new: true });
                const promises = chats.map((chat) => __awaiter(this, void 0, void 0, function* () {
                    const loadPromises = [];
                    const { dom } = appDialogsManager.addDialogNew({
                        peerId: chat.id.toPeerId(true),
                        container: chatlist,
                        avatarSize: 'abitbigger',
                        autonomous: false,
                        wrapOptions: {
                            middleware
                        },
                        loadPromises
                    });
                    dom.lastMessageSpan.append(yield getChatMembersString(chat.id, this.managers, chat));
                    return Promise.all(loadPromises);
                }));
                appDialogsManager.setListClickListener({ list: chatlist, autonomous: true });
                yield Promise.all(promises);
                return chatlist;
            });
            const createPaywall = (limit) => {
                const wall = document.createElement('div');
                wall.classList.add('similar-channels-paywall');
                const btn = Button('btn-primary btn-color-primary', { icon: 'premium_unlock', text: 'UnlockSimilar' });
                btn.classList.add('similar-channels-paywall-button');
                const onClick = () => PopupPremium.show();
                const anchor = anchorCallback(onClick);
                attachClickEvent(btn, onClick);
                anchor.classList.add('primary');
                const subtitle = i18n('SimilarChannels.Unlock', [anchor, limit]);
                subtitle.classList.add('similar-channels-paywall-subtitle');
                wall.append(btn, subtitle);
                return wall;
            };
            let paywall, wasPremium;
            const onPremium = (isPremium) => __awaiter(this, void 0, void 0, function* () {
                var _a;
                if (wasPremium === isPremium) {
                    return;
                }
                middlewareHelper.clean();
                const middleware = middlewareHelper.get();
                const [messagesChats, premiumLimit, isPremiumFeaturesHidden] = yield Promise.all([
                    this.managers.appChatsManager.getChannelRecommendations(this.searchContext.peerId.toChatId()),
                    this.managers.apiManager.getLimit('recommendedChannels', true),
                    apiManagerProxy.isPremiumFeaturesHidden()
                ]);
                const chatlist = yield renderChats(messagesChats.chats, middleware);
                if (!middleware()) {
                    return;
                }
                mediaTab.itemsTab.replaceChildren(chatlist);
                this.afterPerforming(1, mediaTab);
                this.loaded[mediaTab.type] = true;
                const count = (_a = messagesChats.count) !== null && _a !== void 0 ? _a : messagesChats.chats.length;
                this.setCounter(mediaTab.type, count);
                if (!isPremium && !isPremiumFeaturesHidden) {
                    paywall || (paywall = createPaywall(premiumLimit));
                    mediaTab.itemsTab.append(paywall);
                }
            });
            rootScope.addEventListener('premium_toggle', onPremium);
            this.middleware.get().onClean(() => {
                rootScope.removeEventListener('premium_toggle', onPremium);
            });
            return onPremium(rootScope.premium);
        });
    }
    loadSavedDialogs(_a) {
        return __awaiter(this, arguments, void 0, function* ({ mediaTab, middleware, side }) {
            if (this._loadSavedDialogs) {
                return this._loadSavedDialogs(side);
            }
            const xd = new AutonomousSavedDialogList({ appDialogsManager });
            xd.scrollable = this.scrollable;
            xd.sortedList = new SortedDialogList({
                appDialogsManager,
                managers: this.managers,
                log: this.log,
                requestItemForIdx: xd.requestItemForIdx,
                onListShrinked: xd.onListShrinked,
                itemSize: 72,
                scrollable: this.scrollable,
                indexKey: 'index_0',
                virtualFilterId: rootScope.myId,
                extraPaddingBottom: 0
            });
            const list = xd.sortedList.list;
            appDialogsManager.setListClickListener({
                list,
                withContext: true,
                openInner: this.openSavedDialogsInner
            });
            const getCount = () => __awaiter(this, void 0, void 0, function* () {
                const result = yield this.managers.dialogsStorage.getDialogs({ filterId: rootScope.myId });
                return result.count;
            });
            const onAnyUpdate = xd.onAnyUpdate = () => __awaiter(this, void 0, void 0, function* () {
                if (!middleware())
                    return;
                const count = yield getCount();
                this.setCounter(mediaTab.type, count);
            });
            onAnyUpdate();
            mediaTab.itemsTab.append(list);
            this.afterPerforming(1, mediaTab);
            this._loadSavedDialogs = () => Promise.resolve(xd.onChatsScroll());
            middleware.onClean(() => {
                xd.destroy();
                this._loadSavedDialogs = undefined;
            });
            return xd.onChatsScroll();
        });
    }
    renderPeerDialogs(peerIds, group, middleware, type) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!middleware())
                return;
            for (const peerId of peerIds) {
                const { dom } = appDialogsManager.addDialogNew({
                    peerId,
                    container: group.list,
                    avatarSize: 'abitbigger',
                    wrapOptions: {
                        middleware
                    }
                });
                const peer = yield this.managers.appPeersManager.getPeer(peerId);
                const username = yield this.managers.appPeersManager.getPeerUsername(peerId);
                if ('participants_count' in peer) {
                    dom.lastMessageSpan.append(yield getChatMembersString(peerId.toChatId()));
                }
                else if ('bot_active_users' in peer) {
                    dom.lastMessageSpan.append(i18n('BotUsers', [numberThousandSplitter(peer.bot_active_users)]));
                }
                else if (username) {
                    dom.lastMessageSpan.append('@' + username);
                }
                else if (type === 'bots') {
                    dom.lastMessageSpan.append(i18n('UnknownBotUsers'));
                }
            }
            ;
        });
    }
    loadChannels(_a) {
        return __awaiter(this, arguments, void 0, function* ({ mediaTab, middleware }) {
            if (this.searchContext.query) {
                const group = createSearchGroup({ name: 'Channels', type: 'channels', middleware });
                group.setActive();
                group.nameEl.style.display = 'none';
                const SEARCH_LIMIT = 200; // will get filtered anyway
                const { results: globalResults } = yield this.managers.appUsersManager.searchContacts(this.searchContext.query, SEARCH_LIMIT);
                const filteredResultsWithUndefined = yield Promise.all(globalResults.map((user) => __awaiter(this, void 0, void 0, function* () { return (yield this.managers.appPeersManager.isBroadcast(user)) ? user : undefined; })));
                const filteredResults = filteredResultsWithUndefined.filter(Boolean);
                this.renderPeerDialogs(filteredResults.map((user) => user.toPeerId(true)), group, middleware);
                if (filteredResults.length) {
                    mediaTab.itemsTab.append(group.container);
                }
                this.afterPerforming(filteredResults.length, mediaTab);
                this.loaded[mediaTab.type] = true;
                return;
            }
            const dialogs = yield this.managers.dialogsStorage.getCachedDialogs();
            const channelDialogsWithUndefined = yield Promise.all(dialogs.map((dialog) => __awaiter(this, void 0, void 0, function* () { return (yield this.managers.appPeersManager.isBroadcast(dialog.peerId)) ? dialog : undefined; })));
            const channelDialogs = channelDialogsWithUndefined.filter(Boolean);
            if (channelDialogs.length) {
                const group = createSearchGroup({ name: 'Chat.Search.JoinedChannels', type: 'channels', middleware });
                group.setActive();
                mediaTab.itemsTab.append(group.container);
                const SHOW_MORE_LIMIT = 5;
                if (channelDialogs.length > SHOW_MORE_LIMIT)
                    group.needShowMoreButton();
                this.renderPeerDialogs(channelDialogs.map((dialog) => dialog.peerId), group, middleware);
            }
            const recommendations = yield this.managers.appChatsManager.getChannelRecommendations();
            if (recommendations.chats.length) {
                const group = createSearchGroup({ name: 'SimilarChannels', type: 'channels', middleware });
                group.setActive();
                mediaTab.itemsTab.append(group.container);
                this.renderPeerDialogs(recommendations.chats.map((chat) => chat.id.toPeerId(true)), group, middleware);
            }
            this.afterPerforming(1, mediaTab);
            this.loaded[mediaTab.type] = true;
        });
    }
    loadApps(_a) {
        return __awaiter(this, arguments, void 0, function* ({ mediaTab, middleware }) {
            if (this._loadMoreApps) {
                return this._loadMoreApps();
            }
            const onClick = (el) => {
                (() => __awaiter(this, void 0, void 0, function* () {
                    const peerId = el.dataset.peerId.toPeerId();
                    const userFull = yield this.managers.appProfileManager.getProfile(peerId);
                    appImManager.openWebApp({
                        botId: peerId.toUserId(),
                        url: userFull.bot_info.menu_button.url,
                        buttonText: userFull.bot_info.menu_button.text,
                        fromBotMenu: true,
                        peerId
                    });
                }))();
                return false;
            };
            if (this.searchContext.query) {
                const group = createSearchGroup({ name: 'ChatList.Filter.Bots', type: 'apps', onFound: onClick, middleware });
                group.setActive();
                const SEARCH_LIMIT = 200; // will get filtered anyway
                const { results: globalResults } = yield this.managers.appUsersManager.searchContacts(this.searchContext.query, SEARCH_LIMIT);
                const filteredResultsWithUndefined = yield Promise.all(globalResults.map((user) => __awaiter(this, void 0, void 0, function* () { return (yield this.managers.appPeersManager.isBot(user)) ? user : undefined; })));
                const filteredResults = filteredResultsWithUndefined.filter(Boolean);
                this.renderPeerDialogs(filteredResults.map((user) => user.toPeerId(false)), group, middleware, 'bots');
                if (filteredResults.length) {
                    mediaTab.itemsTab.append(group.container);
                }
                this.afterPerforming(filteredResults.length, mediaTab);
                this.loaded[mediaTab.type] = true;
                return;
            }
            const myTopApps = yield rootScope.managers.appUsersManager.getTopPeers('bots_app');
            if (myTopApps.length) {
                const group = createSearchGroup({ name: 'MiniApps.Apps', type: 'apps', onFound: onClick, middleware });
                group.setActive();
                mediaTab.itemsTab.append(group.container);
                const SHOW_MORE_LIMIT = 5;
                if (myTopApps.length > SHOW_MORE_LIMIT)
                    group.needShowMoreButton();
                this.renderPeerDialogs(myTopApps.map((app) => app.id.toPeerId(false)), group, middleware, 'bots');
            }
            const group = createSearchGroup({ name: 'MiniApps.Popular', type: 'apps', onFound: onClick, middleware });
            group.setActive();
            mediaTab.itemsTab.append(group.container);
            let currentOffset = '', loadPromise;
            const APPS_LIMIT_PER_LOAD = 20;
            const loadMoreApps = () => __awaiter(this, void 0, void 0, function* () {
                if (loadPromise ||
                    !middleware() ||
                    currentOffset === undefined)
                    return;
                loadPromise = rootScope.managers.appAttachMenuBotsManager.getPopularAppBots(currentOffset, APPS_LIMIT_PER_LOAD);
                const { nextOffset, userIds } = yield loadPromise;
                yield this.renderPeerDialogs(userIds.map((id) => id.toPeerId(false)), group, middleware, 'bots');
                currentOffset = nextOffset || undefined;
                loadPromise = undefined;
                if (!currentOffset) {
                    this.loaded[mediaTab.type] = true;
                }
            });
            this._loadMoreApps = loadMoreApps;
            yield loadMoreApps();
            middleware.onClean(() => {
                this._loadMoreApps = undefined;
            });
            this.afterPerforming(1, mediaTab);
        });
    }
    loadPosts(_a) {
        return __awaiter(this, arguments, void 0, function* ({ mediaTab, middleware }) {
            if (!this.globalPostsSearch) {
                this.globalPostsSearch = wrapGlobalPostsSearch({
                    middleware,
                    query: this.searchContext.query
                });
                mediaTab.itemsTab.append(this.globalPostsSearch.dom);
            }
            this.globalPostsSearch.loadMore();
        });
    }
    loadGifts() {
        const mediaTab = this.mediaTabsMap.get('gifts');
        if (!mediaTab)
            return Promise.resolve();
        if (!this.stargiftsStore) {
            const middleware = this.middleware.get();
            createRoot((dispose) => {
                var _a, _b;
                middleware.onClean(() => dispose());
                const scrollTarget = this.scrollable.container;
                const { render: giftsList, store, actions, setCollection } = StarGiftsProfileTab({
                    peerId: this.searchContext.peerId,
                    scrollParent: scrollTarget,
                    onCountChange: (count) => {
                        this.setCounter('gifts', count);
                        mediaTab.menuTab.classList.toggle('hide', count === 0);
                        let needChangeActive = false;
                        if (count === 0) {
                            needChangeActive = mediaTab.menuTab.classList.contains('active');
                            mediaTab.menuTab.classList.remove('active');
                        }
                        this.updateContainerHidden(needChangeActive);
                    }
                });
                createEffect(on(() => store.items, (items) => {
                    if (items.length > 0 && store.chosenCollection === ALL_COLLECTIONS_ID) {
                        this.setPinnedGifts(unwrap(items));
                    }
                }));
                this.stargiftsStore = store;
                this.stargiftsActions = actions;
                this.stargiftsSetCollection = setCollection;
                mediaTab.itemsTab.append(getFirstChild(giftsList, (v) => v instanceof Element));
                if (((_a = this.mediaTab) === null || _a === void 0 ? void 0 : _a.type) === 'gifts') {
                    (_b = this.onChangeTab) === null || _b === void 0 ? void 0 : _b.call(this, this.mediaTab);
                }
            });
            return Promise.resolve();
        }
        if (this.stargiftsStore.loading || this.stargiftsStore.loaded) {
            return Promise.resolve();
        }
        return this.stargiftsActions.loadNext();
    }
    loadType(options) {
        var _a;
        var _b;
        const { mediaTab, justLoad, loadCount, middleware, side } = options;
        const { type, inputFilter } = mediaTab;
        let promise = this.loadPromises[type];
        if (promise) {
            return promise;
        }
        if (type === 'members' || type === 'groups') {
            promise = this.loadMembers(options);
        }
        else if (type === 'stories') {
            promise = this.loadStories(options);
        }
        else if (type === 'similar') {
            promise = this.loadSimilarChannels(options);
        }
        else if (type === 'savedDialogs') {
            promise = this.loadSavedDialogs(options);
        }
        else if (type === 'channels') {
            promise = this.loadChannels(options);
        }
        else if (type === 'apps') {
            promise = this.loadApps(options);
        }
        else if (type === 'posts') {
            promise = this.loadPosts(options);
        }
        else if (type === 'gifts') {
            promise = this.loadGifts();
        }
        if (promise) {
            return this.loadPromises[type] = promise.finally(() => {
                if (!middleware()) {
                    return;
                }
                this.loadPromises[type] = null;
                setTimeout(() => {
                    this.scrollable.checkForTriggers();
                }, 0);
            });
        }
        const history = (_a = (_b = this.historyStorage)[inputFilter]) !== null && _a !== void 0 ? _a : (_b[inputFilter] = []);
        if (inputFilter === 'inputMessagesFilterEmpty' && !history.length && type !== 'saved') {
            if (!this.loadedChats) {
                this.loadChats();
                this.loadedChats = true;
            }
            if (!this.searchContext.query.trim() &&
                !this.searchContext.peerId &&
                !this.searchContext.communityId &&
                !this.searchContext.minDate) {
                this.loaded[type] = true;
                return Promise.resolve();
            }
        }
        promise = this.loadPromises[type] = Promise.resolve().then(() => __awaiter(this, void 0, void 0, function* () {
            var _a;
            var _b;
            // render from cache
            if (history.length && this.usedFromHistory[inputFilter] < history.length && !justLoad) {
                const messages = [];
                let used = Math.max(0, this.usedFromHistory[inputFilter]);
                let slicedLength = 0;
                do {
                    const ids = history.slice(used, used + loadCount);
                    used += ids.length;
                    slicedLength += ids.length;
                    // * a mid can have no message behind it (deleted, or a synthetic bound), skip such holes
                    const notFilteredMessages = ids.map((m) => apiManagerProxy.getMessageByPeer(m.peerId, m.mid)).filter(Boolean);
                    // const notFilteredMessages = await Promise.all(promises);
                    messages.push(...this.filterMessagesByType(notFilteredMessages, inputFilter));
                } while (slicedLength < loadCount && used < history.length);
                // если перебор
                /* if(slicedLength > loadCount) {
                  let diff = messages.length - loadCount;
                  messages = messages.slice(0, messages.length - diff);
                  used -= diff;
                } */
                this.usedFromHistory[inputFilter] = used;
                // if(messages.length) {
                return this.performSearchResult({ messages, mediaTab }).finally(() => {
                    setTimeout(() => {
                        this.scrollable.checkForTriggers();
                    }, 0);
                });
                // }
            }
            const lastItem = history[history.length - 1];
            const offsetId = (lastItem === null || lastItem === void 0 ? void 0 : lastItem.mid) || 0;
            const offsetPeerId = (lastItem === null || lastItem === void 0 ? void 0 : lastItem.peerId) || NULL_PEER_ID;
            const options = Object.assign(Object.assign(Object.assign({}, this.searchContext), { inputFilter: { _: inputFilter }, offsetId,
                offsetPeerId, limit: loadCount, nextRate: (_a = (_b = this.nextRates)[type]) !== null && _a !== void 0 ? _a : (_b[type] = 0) }), (type === 'saved' ? { inputFilter: undefined, peerId: rootScope.myId, threadId: this.searchContext.peerId } : {}));
            const value = yield this.managers.appMessagesManager.getHistory(options);
            let messages = value.messages;
            if (!messages && value.history /*  && mediaTab.type === 'saved' */) {
                messages = value.history.map((mid) => apiManagerProxy.getMessageByPeer(options.peerId, mid));
            }
            // * a mid can have no message behind it (deleted, or a synthetic bound), skip such holes
            messages = messages.filter(Boolean);
            history.push(...messages.map((m) => ({ mid: m.mid, peerId: m.peerId })));
            if (!this.counters[type]) {
                this.setCounter(type, value.count);
            }
            if (!middleware()) {
                // this.log.warn('peer changed');
                return;
            }
            // ! Фикс случая, когда не загружаются документы при открытой панели разработчиков (происходит из-за того, что не совпадают критерии отбора документов в getSearch)
            if (value.history.length < loadCount ||
                (this.searchContext.folderId !== undefined && !value.nextRate) ||
                // value.history.length === value.count
                value.isEnd.top) {
                // if((value.count || history.length === value.count) && history.length >= value.count) {
                // this.log(logStr + 'loaded all media', value, loadCount);
                this.loaded[type] = true;
            }
            this.nextRates[type] = value.nextRate;
            if (justLoad) {
                return;
            }
            this.usedFromHistory[inputFilter] = history.length;
            if (!this.loaded[type]) {
                promise.then(() => {
                    setTimeout(() => {
                        if (!middleware())
                            return;
                        // this.log('will preload more');
                        if (this.mediaTab === mediaTab) {
                            const promise = this.load(true, true);
                            if (promise) {
                                promise.then(() => {
                                    if (!middleware())
                                        return;
                                    // this.log('preloaded more');
                                    setTimeout(() => {
                                        this.scrollable.checkForTriggers();
                                    }, 0);
                                });
                            }
                        }
                    }, 0);
                });
            }
            // if(value.history.length) {
            return this.performSearchResult({ messages: this.filterMessagesByType(messages, inputFilter), mediaTab, canAnimateIn: !offsetId });
            // }
        })).catch((err) => {
            this.log.error('load error:', err);
        }).finally(() => {
            this.loadPromises[type] = null;
        });
        return promise;
    }
    canLoadMediaTab(mediaTab) {
        if (mediaTab.type === 'gifts') {
            return !this.stargiftsStore || (!this.stargiftsStore.loading && !this.stargiftsStore.loaded);
        }
        const inputFilter = mediaTab.inputFilter;
        return !this.loaded[mediaTab.type] || (this.historyStorage[inputFilter] && this.usedFromHistory[inputFilter] < this.historyStorage[inputFilter].length);
    }
    isMessageSensitive(message) {
        return isSensitive(usePeer(message.peerId).restriction_reason || []) || isMessageSensitive(message);
    }
    getSearchCounters(filters, canCache = true) {
        const { peerId, threadId } = this.searchContext;
        return this.managers.appMessagesManager.getSearchCounters(peerId, filters, canCache, threadId);
    }
    loadFirstTime() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c;
            const middleware = this.middleware.get();
            const { peerId, threadId } = this.searchContext;
            if (!this.hideEmptyTabs) {
                return;
            }
            const mediaTabs = this.mediaTabs.filter((mediaTab) => mediaTab.inputFilter && mediaTab.inputFilter !== 'inputMessagesFilterEmpty');
            const filterTypes = new Set(mediaTabs.map((mediaTab) => mediaTab.inputFilter));
            if (this.mediaTabsMap.has('media')) {
                filterTypes.add('inputMessagesFilterPhotos');
                filterTypes.add('inputMessagesFilterVideo');
            }
            const filters = Array.from(filterTypes, (inputFilter) => ({ _: inputFilter }));
            const [counters, canViewSavedDialogs, canViewSaved, canViewMembers, canViewGroups, canViewStories, canViewSimilar, canViewGifts, profileTabsData, maybePinnedGifts] = yield Promise.all([
                this.getSearchCounters(filters),
                this.canViewSavedDialogs(),
                this.canViewSaved(),
                this.canViewMembers(),
                this.canViewGroups(),
                this.canViewStories(),
                this.canViewSimilar(),
                this.canViewGifts(),
                this.getProfileTabsData(),
                peerId === rootScope.myId && this.managers.appGiftsManager.getPinnedGifts(peerId)
            ]);
            if (!middleware()) {
                return;
            }
            if (this.loadMutex) {
                yield this.loadMutex;
                if (!middleware()) {
                    return;
                }
            }
            if (this.mediaTabsMap.has('media')) {
                const photos = (_a = counters.find((counter) => counter.filter._ === 'inputMessagesFilterPhotos')) === null || _a === void 0 ? void 0 : _a.count;
                const videos = (_b = counters.find((counter) => counter.filter._ === 'inputMessagesFilterVideo')) === null || _b === void 0 ? void 0 : _b.count;
                this.setMediaCounters({ photos, videos });
            }
            let firstMediaTab;
            let count = 0;
            mediaTabs.forEach((mediaTab) => {
                const counter = counters.find((c) => c.filter._ === mediaTab.inputFilter);
                mediaTab.menuTab.classList.toggle('hide', !counter.count);
                mediaTab.menuTab.classList.remove('active');
                // mediaTab.contentTab.classList.toggle('hide', !counter.count);
                this.setCounter(mediaTab.type, counter.count);
                if (counter.count) {
                    firstMediaTab !== null && firstMediaTab !== void 0 ? firstMediaTab : (firstMediaTab = mediaTab);
                    ++count;
                }
            });
            const savedDialogsTab = this.mediaTabsMap.get('savedDialogs');
            const savedTab = this.mediaTabsMap.get('saved');
            const membersTab = this.mediaTabsMap.get('members');
            const storiesTab = this.mediaTabsMap.get('stories');
            const groupsTab = this.mediaTabsMap.get('groups');
            const similarTab = this.mediaTabsMap.get('similar');
            const giftsTab = this.mediaTabsMap.get('gifts');
            const giftsCount = (_c = profileTabsData.giftsCount) !== null && _c !== void 0 ? _c : 0;
            const showGiftsTab = canViewGifts && giftsCount !== 0;
            const a = [
                [savedDialogsTab, canViewSavedDialogs],
                [savedTab, canViewSaved],
                [storiesTab, canViewStories],
                [membersTab, canViewMembers],
                [groupsTab, canViewGroups],
                [similarTab, canViewSimilar],
                [giftsTab, showGiftsTab]
            ];
            a.forEach(([tab, value]) => {
                if (!tab) {
                    return;
                }
                tab.menuTab.classList.toggle('hide', !value);
                if (value) {
                    ++count;
                }
            });
            this.setCounter('gifts', giftsCount);
            if (canViewStories) {
                firstMediaTab = storiesTab;
                const newTitle = i18n(peerId.isUser() ? 'Stories' : 'ProfileStories');
                storiesTab.menuTabName.replaceWith(storiesTab.menuTabName = newTitle);
            }
            if (canViewMembers) {
                firstMediaTab = membersTab;
            }
            if (canViewSavedDialogs) {
                firstMediaTab = savedDialogsTab;
            }
            if (showGiftsTab && !firstMediaTab) {
                firstMediaTab = giftsTab;
            }
            if (maybePinnedGifts) {
                this.setPinnedGifts(maybePinnedGifts);
            }
            const mainMediaTabType = getMediaTypeForProfileTab(profileTabsData.mainTab);
            this.setMainMediaTab(mainMediaTabType);
            const mainMediaTab = this.mediaTabs.find((mediaTab) => mediaTab.type === mainMediaTabType);
            if (mainMediaTab && !mainMediaTab.menuTab.classList.contains('hide')) {
                firstMediaTab = mainMediaTab;
            }
            this.toggleContainerHidden(!firstMediaTab);
            if (firstMediaTab) {
                this.skipScroll = true;
                this.selectTab(this.mediaTabs.indexOf(firstMediaTab), false);
                // firstMediaTab.menuTab.classList.add('active');
                const isSingle = count <= 1;
                this.navScrollableContainer.classList.toggle('is-single', isSingle);
                this.menuGradient.classList.toggle('hide', isSingle);
            }
        });
    }
    toggleContainerHidden(hidden) {
        this.container.classList.toggle('hide', hidden);
        this.container.parentElement.classList.toggle('search-empty', hidden);
    }
    updateContainerHidden(changeActive = false) {
        this.setMainMediaTab(this.mainMediaTabType);
        const visibleTabs = this.mediaTabs.filter((tab) => !tab.menuTab.classList.contains('hide'));
        this.toggleContainerHidden(visibleTabs.length === 0);
        const isSingle = visibleTabs.length <= 1;
        this.navScrollableContainer.classList.toggle('is-single', isSingle);
        this.menuGradient.classList.toggle('hide', isSingle);
        if (changeActive && visibleTabs.length) {
            this.selectTab(this.mediaTabs.indexOf(visibleTabs[0]), false);
        }
    }
    load() {
        return __awaiter(this, arguments, void 0, function* (single = false, justLoad = false, side = 'bottom') {
            var _a;
            const peerId = this.searchContext.peerId;
            this.log('load', single, peerId, this.loadPromises);
            const middleware = this.middleware.get();
            if (this.firstLoad) {
                yield ((_a = this.loadFirstTimePromise) !== null && _a !== void 0 ? _a : (this.loadFirstTimePromise = this.loadFirstTime()));
                if (!middleware()) {
                    return;
                }
                this.loadFirstTimePromise = undefined;
                this.firstLoad = false;
            }
            let toLoad = single ? [this.mediaTab] : this.mediaTabs.filter((t) => t !== this.mediaTab);
            toLoad = toLoad.filter((mediaTab) => {
                return this.canLoadMediaTab(mediaTab);
            });
            if (peerId.isUser()) {
                findAndSplice(toLoad, (mediaTab) => mediaTab.type === 'members');
            }
            else {
                findAndSpliceAll(toLoad, (mediaTab) => mediaTab.type === 'groups');
            }
            if (!toLoad.length) {
                return;
            }
            const loadCount = justLoad ? 50 : Math.round((windowSize.height / 130 | 0) * 3 * 1.25); // that's good for all types
            const promises = toLoad.map((mediaTab) => {
                return this.loadType({
                    mediaTab,
                    justLoad,
                    loadCount,
                    middleware,
                    side
                });
            });
            return Promise.all(promises).catch((err) => {
                this.log.error('Load error all promises:', err);
            });
        });
    }
    setPinnedGifts(gifts) {
        const giftsTab = this.mediaTabsMap.get('gifts');
        const menuTabName = giftsTab === null || giftsTab === void 0 ? void 0 : giftsTab.menuTabName;
        if (!menuTabName)
            return;
        menuTabName.classList.add('search-super-pinned-gifts-wrap');
        Promise.all(gifts.slice(0, 3).map((gift) => __awaiter(this, void 0, void 0, function* () {
            const div = document.createElement('div');
            yield wrapSticker({
                div,
                static: true,
                doc: gift.sticker,
                middleware: this.middleware.get(),
                width: 18,
                height: 18
            }).then(({ render }) => render);
            return div;
        }))).then((gifts) => {
            let wrap = menuTabName.querySelector('.search-super-pinned-gifts');
            if (gifts.length === 0) {
                wrap === null || wrap === void 0 ? void 0 : wrap.remove();
                return;
            }
            if (!wrap) {
                wrap = document.createElement('div');
                wrap.className = 'search-super-pinned-gifts';
                menuTabName.append(wrap);
            }
            wrap.replaceChildren(...gifts);
        });
    }
    canViewSavedDialogs() {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.searchContext.peerId !== rootScope.myId || this.searchContext.threadId || !this.mediaTabsMap.has('savedDialogs')) {
                return false;
            }
            try {
                yield this.managers.dialogsStorage.getDialogs({
                    filterId: rootScope.myId
                });
                return true;
            }
            catch (err) {
                return false;
            }
        });
    }
    canViewSaved() {
        const { peerId, threadId } = this.searchContext;
        if (threadId || rootScope.myId === peerId) {
            return false;
        }
        return this.managers.appMessagesManager.getHistory({
            peerId: rootScope.myId,
            threadId: this.searchContext.peerId,
            limit: 50
        }).then((historyResult) => {
            return !!historyResult.count;
        }).catch(() => {
            return false;
        });
    }
    canViewMembers() {
        const { peerId } = this.searchContext;
        const isAnyChat = peerId.isAnyChat();
        if (!isAnyChat || !this.mediaTabsMap.has('members'))
            return Promise.resolve(false);
        const chatId = peerId.toChatId();
        return Promise.all([
            this.managers.appChatsManager.isBroadcast(chatId),
            this.managers.appChatsManager.hasRights(chatId, 'view_participants'),
            this.managers.appChatsManager.isForum(chatId)
        ]).then(([isBroadcast, hasRights, isForum]) => {
            return !isBroadcast && hasRights && (!this.searchContext.threadId || !isForum);
        });
    }
    canViewGroups() {
        return __awaiter(this, void 0, void 0, function* () {
            const { peerId } = this.searchContext;
            if (!peerId.isUser() || !this.mediaTabsMap.has('groups'))
                return false;
            const userFull = yield this.managers.appProfileManager.getProfile(peerId.toUserId());
            return !!userFull.common_chats_count;
        });
    }
    canViewStories() {
        return __awaiter(this, void 0, void 0, function* () {
            const { peerId, threadId } = this.searchContext;
            if (!this.mediaTabsMap.has('stories') || threadId /*  || !this.onStoriesLengthChange */) {
                return false;
            }
            if (peerId === rootScope.myId) {
                return false;
            }
            if (peerId.isUser()) {
                const promise = this.storiesArchive ?
                    this.managers.appStoriesManager.getStoriesArchive(peerId, 1) :
                    this.managers.appStoriesManager.getPinnedStories(peerId, 1);
                return promise.then(({ count }) => !!count).catch(() => false);
            }
            const chatFull = yield this.managers.appProfileManager.getChatFull(peerId.toChatId());
            return !!chatFull.pFlags.stories_pinned_available;
        });
    }
    canViewSimilar() {
        return __awaiter(this, void 0, void 0, function* () {
            const { peerId } = this.searchContext;
            if (peerId.isUser()) {
                return false;
            }
            try {
                const messagesChats = yield this.managers.appChatsManager.getChannelRecommendations(peerId.toChatId());
                return !!messagesChats.chats.length;
            }
            catch (err) {
                return false;
            }
        });
    }
    canViewGifts() {
        return !this.searchContext.threadId && this.mediaTabsMap.has('gifts');
    }
    getProfileTabsData() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const { peerId, threadId } = this.searchContext;
            if (threadId) {
                return {};
            }
            const full = yield this.managers.appProfileManager.getProfileByPeerId(peerId);
            const profile = full;
            return {
                giftsCount: (_a = profile.stargifts_count) !== null && _a !== void 0 ? _a : 0,
                mainTab: this.useMainProfileTab ? profile.main_tab : undefined
            };
        });
    }
    cleanup() {
        var _a, _b, _c;
        ++this.mediaFilterChangeId;
        ++this.mediaCountersRefreshId;
        ++this.mediaCountersVersion;
        this.mediaCounters = {};
        (_a = this.onMediaCountersChange) === null || _a === void 0 ? void 0 : _a.call(this);
        this.mediaFilterCommittedState = undefined;
        this.mediaFilterStagingItemsTab = undefined;
        const mediaTab = this.mediaTabsMap.get('media');
        if ((mediaTab === null || mediaTab === void 0 ? void 0 : mediaTab.inputFilter) && mediaTab.itemsTab) {
            this.mediaFilterCommittedInputFilter = mediaTab.inputFilter;
            this.tabs[mediaTab.inputFilter] = mediaTab.itemsTab;
        }
        this.loadPromises = {};
        this.loaded = {};
        this.loadedChats = false;
        this.nextRates = {};
        this.firstLoad = true;
        this.prevTabId = -1;
        this.counters = {};
        this.setMainMediaTab();
        this.lazyLoadQueue.clear();
        this.mediaTabs.forEach((mediaTab) => {
            const { inputFilter } = mediaTab;
            if (!inputFilter) {
                return;
            }
            this.usedFromHistory[inputFilter] = -1;
        });
        if ((_b = this.selection) === null || _b === void 0 ? void 0 : _b.isSelecting) {
            this.selection.cancelSelection();
        }
        // * must go to first tab (это костыль)
        /* const membersTab = this.mediaTabsMap.get('members');
        if(membersTab) {
          const tab = this.canViewMembers() ? membersTab : this.mediaTabs[this.mediaTabs.indexOf(membersTab) + 1];
          this.mediaTab = tab;
        } */
        this.middleware.clean();
        this.loadFirstTimePromise = undefined;
        this.cleanScrollPositions();
        this.membersList = undefined;
        this.membersParticipantMap = undefined;
        (_c = this.membersMiddlewareHelper) === null || _c === void 0 ? void 0 : _c.destroy();
        this.membersMiddlewareHelper = undefined;
        this.globalPostsSearch = undefined;
    }
    cleanScrollPositions() {
        this.mediaTabs.forEach((mediaTab) => {
            mediaTab.scroll = undefined;
        });
    }
    updateScrollDateBadge(canShow) {
        var _a, _b;
        const mediaTab = this.mediaTab;
        if (!canShow || !supportsSharedMediaScrollDate(mediaTab === null || mediaTab === void 0 ? void 0 : mediaTab.type)) {
            (_a = this.scrollDateBadge) === null || _a === void 0 ? void 0 : _a.hide();
            return;
        }
        (_b = this.scrollDateBadge) !== null && _b !== void 0 ? _b : (this.scrollDateBadge = createSharedMediaScrollDateBadge({
            mount: (element) => this.tabsContainer.before(element),
            getAnchorTop: () => this.navScrollableContainer.getBoundingClientRect().bottom,
            getItems: () => {
                const mediaTab = this.mediaTab;
                return mediaTab.type === 'stories' ?
                    mediaTab.contentTab.querySelectorAll('.stories-album-content .search-super-item[data-timestamp]') :
                    mediaTab.itemsTab.children;
            }
        }));
        this.scrollDateBadge.update(true);
    }
    cleanupHTML() {
        var _a;
        (_a = this.scrollDateBadge) === null || _a === void 0 ? void 0 : _a.reset();
        this.mediaTabs.forEach((tab) => {
            tab.itemsTab.replaceChildren();
            if (tab.hideOn) {
                tab.hideOn.classList.add('hide');
            }
            if (this.hideEmptyTabs) {
                // tab.menuTab.classList.add('hide');
                this.container.classList.add('hide');
                this.container.parentElement.classList.add('search-empty');
            }
            if (tab.type === 'chats') {
                return;
            }
            if (tab.inputFilter && !this.historyStorage[tab.inputFilter]) {
                const parent = tab.contentTab.parentElement;
                if (!parent.querySelector('.preloader')) {
                    putPreloader(parent, true);
                }
                const empty = parent.querySelector('.content-empty');
                empty === null || empty === void 0 ? void 0 : empty.remove();
            }
        });
        this.searchGroupMedia.clear();
        this.scrollable.scrollPosition = 0;
    }
    copySearchContext(newInputFilter, nextRate, skipSensitive) {
        const context = copy(this.searchContext);
        context.inputFilter = { _: newInputFilter };
        context.nextRate = nextRate;
        context.skipSensitive = skipSensitive;
        return context;
    }
    setQuery({ peerId, query, threadId, historyStorage, folderId, minDate, maxDate, chatType, communityId }) {
        this.searchContext = {
            peerId,
            query: query || '',
            inputFilter: { _: this.mediaTab.inputFilter },
            threadId,
            folderId,
            minDate,
            maxDate,
            chatType,
            communityId
        };
        this.historyStorage = historyStorage !== null && historyStorage !== void 0 ? historyStorage : {};
        this.cleanup();
    }
    destroy() {
        var _a, _b;
        this.cleanup();
        this.listenerSetter.removeAll();
        this.scrollable.destroy();
        (_a = this.swipeHandler) === null || _a === void 0 ? void 0 : _a.removeListeners();
        (_b = this.selection) === null || _b === void 0 ? void 0 : _b.cleanup();
        this.scrollStartCallback =
            this.onChangeTab =
                this.selectTab =
                    this.searchContextMenu =
                        this.swipeHandler =
                            this.selection =
                                undefined;
    }
}
