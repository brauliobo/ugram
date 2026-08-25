var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import appImManager from '@lib/appImManager';
import rootScope from '@lib/rootScope';
import animationIntersector from '@components/animationIntersector';
import TransitionSlider from '@components/transition';
import LazyLoadQueue from '@components/lazyLoadQueue';
import appSidebarRight from '@components/sidebarRight';
import StickyIntersector from '@components/stickyIntersector';
import EmoticonsDropdownShell from '@components/emoticonsDropdown/EmoticonsDropdown.vue';
import EmoticonsDropdownController, {EMOJI_TEXT_COLOR} from '@components/emoticonsDropdown/emoticonsDropdownController';
import EmojiTab from '@components/emoticonsDropdown/tabs/emoji';
import GifsTab from '@components/emoticonsDropdown/tabs/gifs';
import StickersTab from '@components/emoticonsDropdown/tabs/stickers';
import { MOUNT_CLASS_TO } from '@config/debug';
import {createEmoticonsSearchNavigation, EMOTICONS_SEARCH_ROUTE} from '@components/sidebarRight/tabs/emoticonsSearchRoutes';
import findUpClassName from '@helpers/dom/findUpClassName';
import findUpTag from '@helpers/dom/findUpTag';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import whichChild from '@helpers/dom/whichChild';
import cancelEvent from '@helpers/dom/cancelEvent';
import DropdownHover from '@helpers/dropdownHover';
import { IS_APPLE_MOBILE } from '@environment/userAgent';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import overlayCounter from '@helpers/overlayCounter';
import { getAppWindow, getOverlayRoot } from '@helpers/appWindow';
import noop from '@helpers/noop';
import { FocusDirection } from '@helpers/fastSmoothScroll';
import BezierEasing from '@vendor/bezierEasing';
import RichInputHandler from '@helpers/dom/richInputHandler';
import { getCaretPosF } from '@helpers/dom/getCaretPosNew';
import ListenerSetter from '@helpers/listenerSetter';
import { toastNew } from '@components/toast';
import { POSTING_NOT_ALLOWED_MAP } from '@components/chat/input';
import safeAssign from '@helpers/object/safeAssign';
import { mountVue } from '@/vue';
export const EMOTICONSSTICKERGROUP = 'emoticons-dropdown';
const easing = BezierEasing(0.42, 0.0, 0.58, 1.0);
const scrollOptions = {
    forceDuration: 150,
    transitionFunction: easing,
    maxDistance: 150
};
export {EMOJI_TEXT_COLOR};
export class EmoticonsDropdown extends DropdownHover {
    constructor(options = {}) {
        const shellController = new EmoticonsDropdownController({isStandalone: !!options.tabsToRender});
        const vueHost = document.createElement('div');
        vueHost.dataset.vueMountOwner = 'emoticons-dropdown';
        const vueMount = mountVue({
            component: EmoticonsDropdownShell,
            target: vueHost,
            props: {controller: shellController}
        });
        super({
            element: shellController.getElements().element,
            ignoreOutClickClassName: 'input-message-input'
        });
        this.shellController = shellController;
        this.vueHost = vueHost;
        this.vueMount = vueMount;
        this.lazyLoadQueue = new LazyLoadQueue(1);
        this.tabsToRender = [];
        this.checkRights = () => __awaiter(this, void 0, void 0, function* () {
            var _a;
            (_a = this.managers) !== null && _a !== void 0 ? _a : (this.managers = rootScope.managers);
            const { peerId, threadId } = this.chatInput.chat;
            yield this.shellController.refreshRights((action) => {
                return this.managers.appMessagesManager.canSendToPeer(peerId, threadId, action);
            }, {reconcile: false});
            if (this.init) {
                return;
            }
            this.shellController.reconcileRights();
            const emojiTab = this.getTab(EmojiTab);
            emojiTab === null || emojiTab === void 0 ? void 0 : emojiTab.toggleCustomCategory();
        });
        this.onMediaClick = (e_1, ...args_1) => __awaiter(this, [e_1, ...args_1], void 0, function* (e, clearDraft = false, silent, ignoreNoPremium) {
            const target = findUpTag(e.target, 'DIV');
            if (!target)
                return false;
            const docId = target.dataset.docId;
            if (!docId)
                return false;
            return this.sendDocId({ document: docId, clearDraft, silent, target, ignoreNoPremium });
        });
        safeAssign(this, options);
        this.textColor = () => this.shellController.getTextColor();
        this.listenerSetter = new ListenerSetter();
        this.isStandalone = !!(options === null || options === void 0 ? void 0 : options.tabsToRender);
        this.element.classList.toggle('is-standalone', this.isStandalone);
        this.animationGroup = options.animationGroup || EMOTICONSSTICKERGROUP;
        this.searchNavigation = createEmoticonsSearchNavigation({sidebar: appSidebarRight});
        this.configureShellController(options);
        this.addEventListener('open', () => this.shellController.beginOpen());
        this.addEventListener('opened', () => this.shellController.finishOpen());
        this.addEventListener('openAfterLayout', () => this.shellController.afterOpenLayout());
        this.addEventListener('close', () => this.shellController.beginClose());
        this.addEventListener('closed', () => this.shellController.finishClose());
    }
    configureShellController(options) {
        this.shellController.setCallbacks({
            onBeforeSelect: () => animationIntersector.checkAnimations(true, this.animationGroup),
            onClose: () => {
                var _a;
                this.lazyLoadQueue.lock();
                animationIntersector.lockIntersectionGroup(this.animationGroup);
                animationIntersector.checkAnimations(true, this.animationGroup);
                const tab = this.tab;
                (_a = tab.onClose) === null || _a === void 0 ? void 0 : _a.call(tab);
            },
            onClosed: () => {
                var _a;
                animationIntersector.unlockIntersectionGroup(this.animationGroup);
                this.lazyLoadQueue.unlock();
                this.lazyLoadQueue.refresh();
                this.savedRange = undefined;
                const tab = this.tab;
                (_a = tab.onClosed) === null || _a === void 0 ? void 0 : _a.call(tab);
            },
            onDelete: (event) => this.deleteBackward(event),
            onDenied: (action) => toastNew({langPackKey: POSTING_NOT_ALLOWED_MAP[action]}),
            onOpen: () => __awaiter(this, void 0, void 0, function* () {
                var _a;
                if (IS_TOUCH_SUPPORTED) {
                    blurActiveElement();
                }
                if (options.getOpenPosition) {
                    const rect = options.getOpenPosition();
                    this.element.style.setProperty('--top', rect.top + 'px');
                    this.element.style.setProperty('--left', rect.left + 'px');
                }
                if (options.customParentElement) {
                    const customParent = options.customParentElement;
                    const parent = typeof (customParent) === 'function' ? customParent() : customParent;
                    parent.append(this.element);
                }
                else if (this.element.parentElement !== this.chatInput.chatInput) {
                    this.chatInput.chatInput.append(this.element);
                }
                this.savedRange = this.getGoodRange();
                this.lazyLoadQueue.lock();
                animationIntersector.lockIntersectionGroup(this.animationGroup);
                const tab = this.tab;
                (_a = tab.onOpen) === null || _a === void 0 ? void 0 : _a.call(tab);
            }),
            onOpenAfterLayout: () => {
                if (options.getOpenPosition) {
                    this.element.style.setProperty('--width', this.element.offsetWidth + 'px');
                }
            },
            onOpened: () => {
                var _a;
                animationIntersector.unlockIntersectionGroup(this.animationGroup);
                this.lazyLoadQueue.unlockAndRefresh();
                const tab = this.tab;
                (_a = tab.onOpened) === null || _a === void 0 ? void 0 : _a.call(tab);
            },
            onPeerChanged: () => {
                this.tabsToRender.forEach((tab) => { var _a; return (_a = tab.onPeerChanged) === null || _a === void 0 ? void 0 : _a.call(tab); });
                if (this._chatInput || this.isStandalone) {
                    return;
                }
                this.checkRights();
            },
            onPeerChanging: () => {
                if (this._chatInput || this.isStandalone) {
                    return;
                }
                this.toggle(false);
            },
            onReselect: () => {
                const {tab} = this;
                this.scrollTo(tab, tab.scrollable.container);
            },
            onSearch: (tabId) => {
                const stickersTab = this.getTab(StickersTab);
                const route = tabId === (stickersTab === null || stickersTab === void 0 ? void 0 : stickersTab.tabId) ? EMOTICONS_SEARCH_ROUTE.stickers : EMOTICONS_SEARCH_ROUTE.gifs;
                void this.searchNavigation.open(route);
            },
            onSelect: (id, animate) => this.selectTabTransition(id, animate)
        });
    }
    deleteBackward(e) {
        cancelEvent(e);
        const input = this.chatInput.messageInput;
        let range = RichInputHandler.getInstance().getSavedRange(input);
        if (!range) {
            range = input.ownerDocument.createRange();
            range.setStartAfter(input.lastChild);
        }
        const newRange = range.cloneRange();
        if (range.collapsed) {
            const {node, offset} = getCaretPosF(input, range.endContainer, range.endOffset);
            let newStartNode;
            if (offset) {
                newStartNode = node;
            }
            else {
                newStartNode = node.previousSibling;
                if (!newStartNode) {
                    return;
                }
                while (newStartNode.nodeType === newStartNode.TEXT_NODE && !newStartNode.nodeValue && (newStartNode = newStartNode.previousSibling)) {
                }
                if (newStartNode.nodeType === newStartNode.ELEMENT_NODE && !newStartNode.isContentEditable) {
                    return;
                }
            }
            if (newStartNode.nodeType === newStartNode.ELEMENT_NODE && newStartNode.tagName === 'IMG') {
                newRange.selectNode(newStartNode);
            }
            else {
                const text = [...newStartNode.textContent];
                let t;
                if (offset) {
                    let length = 0;
                    t = text.find((text) => (length += text.length, length >= offset));
                }
                else {
                    t = text.pop() || '';
                }
                const newOffset = offset ? offset - t.length : newStartNode.textContent.length - t.length;
                newRange.setStart(newStartNode, newOffset);
            }
        }
        newRange.deleteContents();
        this.chatInput.messageInputField.simulateInputEvent();
    }
    canUseEmoji(emoji, showToast) {
        var _a;
        (_a = this.init) === null || _a === void 0 ? void 0 : _a.call(this);
        return this.getTab(EmojiTab).canUseEmoji(emoji, undefined, showToast);
    }
    get tab() {
        return this.tabs[this.tabId];
    }
    get tabId() {
        return this.shellController.getSnapshot().activeTabId;
    }
    get rights() {
        return this.shellController.getRights();
    }
    get chatInput() {
        return this._chatInput || appImManager.chat.input;
    }
    set chatInput(chatInput) {
        const changed = this._chatInput !== chatInput;
        this._chatInput = chatInput;
        if (changed && this.chatInput !== undefined) {
            this.checkRights();
        }
    }
    get intersectionOptions() {
        return { root: this.getElement() };
    }
    setTextColor(textColor = EMOJI_TEXT_COLOR) {
        this.shellController.setTextColor(textColor);
        // this.getTab(EmojiTab)?.setTextColor(textColor);
    }
    getTab(instance) {
        return this.tabsToRender.find((tab) => tab instanceof instance);
    }
    init() {
        var _a, _b, _c, _d, _e, _f;
        this.managers = rootScope.managers;
        if (!this.tabsToRender.length) {
            this.tabsToRender = [
                new EmojiTab({ managers: this.managers, preloaderDelay: 200 }),
                new StickersTab(this.managers),
                new GifsTab({ managers: this.managers })
            ];
        }
        this.tabs = {};
        this.tabsToRender.forEach((tab, idx) => {
            tab.emoticonsDropdown = this;
            tab.tabId = idx;
            this.tabs[idx] = tab;
        });
        const shellElements = this.shellController.getElements();
        this.container = shellElements.container;
        this.container.prepend(...this.tabsToRender.map((tab) => tab.container));
        this.tabsEl = shellElements.tabs;
        this.searchButton = shellElements.searchButton;
        this.deleteBtn = shellElements.deleteButton;
        this.selectTabTransition = TransitionSlider({
            content: this.container,
            type: 'tabs',
            listenerSetter: this.listenerSetter,
            onTransitionEnd: () => {
                var _a;
                const {tab} = this;
                (_a = tab.init) === null || _a === void 0 ? void 0 : _a.call(tab);
                animationIntersector.checkAnimations(false, this.animationGroup);
            }
        });
        const HIDE_EMOJI_TAB = IS_APPLE_MOBILE && false;
        const INIT_TAB_ID = (_d = (_b = (_a = (HIDE_EMOJI_TAB ? this.getTab(StickersTab) : this.getTab(EmojiTab))) === null || _a === void 0 ? void 0 : _a.tabId) !== null && _b !== void 0 ? _b : (_c = this.tabsToRender[0]) === null || _c === void 0 ? void 0 : _c.tabId) !== null && _d !== void 0 ? _d : 0;
        const emojiTab = this.getTab(EmojiTab);
        const stickersTab = this.getTab(StickersTab);
        const gifsTab = this.getTab(GifsTab);
        this.shellController.configureTabs({
            emojiTabId: emojiTab === null || emojiTab === void 0 ? void 0 : emojiTab.tabId,
            gifsTabId: gifsTab === null || gifsTab === void 0 ? void 0 : gifsTab.tabId,
            hideEmojiTab: HIDE_EMOJI_TAB,
            stickersTabId: stickersTab === null || stickersTab === void 0 ? void 0 : stickersTab.tabId,
            tabsCount: this.tabsToRender.length
        });
        this.selectTab = (id, animate = true) => this.shellController.requestTab(id, animate);
        this.selectTab(INIT_TAB_ID, false);
        (_f = (_e = this.tabs[INIT_TAB_ID]).init) === null || _f === void 0 ? void 0 : _f.call(_e); // onTransitionEnd не вызовется, т.к. это первая открытая вкладка
        if (!IS_TOUCH_SUPPORTED) {
            let lastMouseMoveEvent, mouseMoveTarget;
            const onMouseMove = (e) => {
                lastMouseMoveEvent = e;
            };
            this.listenerSetter.add(overlayCounter)('change', (isActive) => {
                if (isActive) {
                    if (!mouseMoveTarget) {
                        // Bind to the active app window's body (PiP-aware) and keep the exact reference so the
                        // matching remove below targets the same element even if the active window changed.
                        mouseMoveTarget = getOverlayRoot();
                        this.listenerSetter.add(mouseMoveTarget)('mousemove', onMouseMove);
                    }
                }
                else if (mouseMoveTarget) {
                    this.listenerSetter.removeManual(mouseMoveTarget, 'mousemove', onMouseMove);
                    mouseMoveTarget = undefined;
                    if (lastMouseMoveEvent) {
                        this.onMouseOut(lastMouseMoveEvent);
                    }
                }
            });
        }
        this.listenerSetter.add(appImManager)('peer_changing', () => this.shellController.peerChanging());
        this.listenerSetter.add(appImManager)('peer_changed', () => this.shellController.peerChanged());
        this.shellController.peerChanged();
        const ret = super.init();
        this.init = undefined;
        return ret;
    }
    getElement() {
        return this.element;
    }
    scrollTo(tab, element) {
        tab.scrollable.scrollIntoViewNew(Object.assign({ element: element, axis: 'y', position: 'start', getElementPosition: tab.scrollable.container === element ? () => -element.scrollTop : undefined }, scrollOptions));
    }
    sendDocId(options) {
        return __awaiter(this, void 0, void 0, function* () {
            if (yield this.chatInput.sendMessageWithDocument(options)) {
                /* dropdown.classList.remove('active');
                toggleEl.classList.remove('active'); */
                if (emoticonsDropdown.container) {
                    emoticonsDropdown.forceClose = true;
                    // emoticonsDropdown.container.classList.add('disable-hover');
                    emoticonsDropdown.toggle(false);
                }
                return true;
            }
            else {
                console.warn('got no doc by id:', document);
                return false;
            }
        });
    }
    addLazyLoadQueueRepeat(lazyLoadQueue, processInvisibleDiv, middleware) {
        const listenerSetter = new ListenerSetter();
        listenerSetter.add(this)('close', () => {
            lazyLoadQueue.lock();
        });
        listenerSetter.add(this)('closed', () => {
            const divs = lazyLoadQueue.intersector.getVisible();
            for (const div of divs) {
                processInvisibleDiv(div);
            }
            lazyLoadQueue.intersector.clearVisible();
        });
        listenerSetter.add(this)('opened', () => {
            lazyLoadQueue.unlockAndRefresh();
        });
        middleware.onClean(() => {
            listenerSetter.removeAll();
        });
    }
    getSavedRange() {
        return this.getGoodRange() || this.savedRange;
    }
    getGoodRange() {
        var _a;
        const sel = getAppWindow().getSelection();
        if (sel.rangeCount && getAppWindow().document.activeElement === ((_a = this.chatInput) === null || _a === void 0 ? void 0 : _a.messageInput)) {
            return sel.getRangeAt(0);
        }
    }
    destroy() {
        this.cleanup();
        this.listenerSetter.removeAll();
        this.tabsToRender.forEach((tab) => { var _a, _b; return (_b = (_a = tab).destroy) === null || _b === void 0 ? void 0 : _b.call(_a); });
        this.vueMount.unmount();
        this.vueHost.remove();
    }
    hideAndDestroy() {
        return this.toggle(false).then(() => {
            return this.destroy();
        });
    }
}
EmoticonsDropdown.menuOnClick = (emoticons, menu, scrollable, menuScroll, prevTab, listenerSetter) => {
    let jumpedTo = -1;
    const scrollToTab = (tab, f) => {
        const m = tab.menuScroll || menuScroll;
        if (m) {
            m.scrollIntoViewNew(Object.assign({ element: tab.elements.menuTab, position: 'center', axis: 'x', getElementPosition: f ? ({ elementPosition }) => {
                    return elementPosition - 106;
                } : undefined }, scrollOptions));
        }
    };
    const setActive = (tab, scroll = true) => {
        if (tab === prevTab) {
            return false;
        }
        let f = false;
        if (prevTab) {
            prevTab.elements.menuTab.classList.remove('active');
            if (prevTab.menuScroll && prevTab.menuScroll !== tab.menuScroll) {
                f = true;
                // scroll to first
                prevTab.menuScroll.container.parentElement.classList.remove('active');
                prevTab.menuScroll.scrollIntoViewNew(Object.assign({ element: prevTab.menuScroll.firstElementChild, forceDirection: scroll ? undefined : FocusDirection.Static, position: 'center', axis: 'x' }, scrollOptions));
            }
        }
        tab.elements.menuTab.classList.add('active');
        if (tab.menuScroll) {
            tab.menuScroll.container.parentElement.classList.add('active');
            scroll && menuScroll.scrollIntoViewNew(Object.assign({ element: tab.menuScroll.container.parentElement, position: 'center', axis: 'x' }, scrollOptions));
        }
        if (prevTab) {
            scrollToTab(tab, f);
        }
        prevTab = tab;
        return true;
    };
    const setActiveStatic = (tab) => {
        if (prevTab === null || prevTab === void 0 ? void 0 : prevTab.local) {
            return;
        }
        emoticons.scrollable.scrollPosition = tab.elements.container.offsetTop + 1;
        const s = emoticons.menuScroll.container;
        const e = tab.elements.menuTab;
        s.scrollLeft = e.offsetLeft - s.clientWidth / 2 + e.offsetWidth / 2;
        setActive(tab, false);
    };
    let scrollingToContent = false;
    const stickyIntersector = new StickyIntersector(scrollable.container, (stuck, target) => {
        if (scrollingToContent) {
            return;
        }
        // console.log('sticky scrollTop', stuck, target, scrollable.container.scrollTop, jumpedTo);
        if (Math.abs(jumpedTo - scrollable.scrollPosition) <= 1) {
            return;
        }
        else {
            jumpedTo = -1;
        }
        const tab = emoticons.getCategoryByContainer(target);
        // the entry may describe a category deleted since the observer queued it
        if (!(tab === null || tab === void 0 ? void 0 : tab.elements.menuTab)) {
            return;
        }
        const which = whichChild(target);
        if (!stuck && (which || tab.menuScroll)) {
            return;
        }
        setActive(tab);
    });
    attachClickEvent(menu, (e) => {
        cancelEvent(e);
        let target = findUpClassName(e.target, 'menu-horizontal-div-item');
        if (!target) {
            target = findUpClassName(e.target, 'menu-horizontal-inner');
            if (!target || target.classList.contains('active')) {
                return;
            }
            target = target.firstElementChild.firstElementChild;
        }
        const which = whichChild(target);
        const tab = emoticons.getCategoryByMenuTab(target);
        /* if(menuScroll) {
          menuScroll.scrollIntoView(target, false, 0);
        } */
        if (setActive(tab)) {
            // scrollToTab(tab);
            // return;
        }
        let offsetTop = 0, additionalOffset = 0;
        if (which > 0 || tab.menuScroll) {
            const element = tab.elements.container;
            additionalOffset = 1;
            offsetTop = element.offsetTop + additionalOffset; // * due to stickyIntersector
        }
        jumpedTo = offsetTop;
        scrollingToContent = true;
        scrollable.scrollIntoViewNew(Object.assign({ element: offsetTop ? tab.elements.container : scrollable.firstElementChild, position: 'start', axis: 'y', getElementPosition: offsetTop ? ({ elementPosition }) => elementPosition + additionalOffset : undefined, startCallback: () => {
                if (emoticons instanceof EmojiTab && !emoticons.isCategoryVisible(tab)) {
                    emoticons._onCategoryVisibility(tab, true);
                }
            } }, scrollOptions)).finally(() => {
            setActive(tab);
            scrollingToContent = false;
        });
    }, { listenerSetter });
    const a = scrollable.onAdditionalScroll ? scrollable.onAdditionalScroll.bind(scrollable) : noop;
    scrollable.onAdditionalScroll = () => {
        emoticons.content.parentElement.classList.toggle('no-border-top', scrollable.scrollPosition <= 0 ||
            emoticons.container.classList.contains('is-searching'));
        a();
    };
    emoticons.content.parentElement.classList.add('no-border-top');
    return { stickyIntersector, setActive, setActiveStatic };
};
const emoticonsDropdown = new EmoticonsDropdown();
MOUNT_CLASS_TO.emoticonsDropdown = emoticonsDropdown;
export default emoticonsDropdown;
