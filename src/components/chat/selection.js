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
import Button from '@components/button';
import ButtonIcon from '@components/buttonIcon';
import CheckboxField from '@components/checkboxField';
import SetTransition from '@components/singleTransition';
import ListenerSetter from '@helpers/listenerSetter';
import { IS_MOBILE_SAFARI } from '@environment/userAgent';
import { i18n } from '@lib/langPack';
import findUpClassName from '@helpers/dom/findUpClassName';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import cancelEvent from '@helpers/dom/cancelEvent';
import { getAppWindow } from '@helpers/appWindow';
import cancelSelection from '@helpers/dom/cancelSelection';
import getSelectedText from '@helpers/dom/getSelectedText';
import replaceContent from '@helpers/dom/replaceContent';
import isInDOM from '@helpers/dom/isInDOM';
import { randomLong } from '@helpers/random';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import findUpAsChild from '@helpers/dom/findUpAsChild';
import EventListenerBase from '@helpers/eventListenerBase';
import safeAssign from '@helpers/object/safeAssign';
import { attachContextMenuListener } from '@helpers/dom/attachContextMenuListener';
import flatten from '@helpers/array/flatten';
import IS_STANDALONE from '@environment/standalone';
import { expandAlbumSelectionRange, isSameGroupedSelectionUnit, setAlbumItemsSelection } from '@components/chat/selectionRange';
import { ChatType } from './chatType';
import ChatInputPlate from '@components/chat/controlPlate.js';
import isSameMessageSelectionGroup, { getMessageSelectionGroup } from '@components/chat/isSameMessageSelectionGroup';
const accumulateMapSet = (map) => {
    return [...map.values()].reduce((acc, v) => acc + v.size, 0);
};
const getAppNavigationController = () => {
    return import('@components/appNavigationController').then(({ default: appNavigationController }) => appNavigationController);
};
const createPopup = (loadPopup, ...args) => {
    return Promise.all([
        import('@components/popups'),
        loadPopup()
    ]).then(([{ default: PopupElement }, { default: Popup }]) => {
        PopupElement.createPopup(Popup, ...args);
    });
};
const showDeleteMessagesPopup = (...args) => createPopup(() => import('@components/popups/deleteMessages'), ...args);
const showForwardMessagesPopup = (...args) => {
    return import('@components/popups/forward').then(({ default: showForwardPopup }) => showForwardPopup(...args));
};
const showReportMessagesPopup = (...args) => {
    return import('@components/popups/reportAd').then(({ showSelectedMessagesReport }) => showSelectedMessagesReport(...args));
};
const showSendNowPopup = (...args) => createPopup(() => import('@components/popups/sendNow'), ...args);
// const MIN_CLICK_MOVE = 32; // minimum bubble height
export class AppSelection extends EventListenerBase {
    constructor(options) {
        super(false);
        this.selectedMids = new Map();
        this.isSelecting = false;
        this.nativeTextSelection = undefined;
        this.onMouseDown = (e) => {
            // console.log('selection mousedown', e);
            const element = findUpClassName(e.target, this.targetLookupClassName);
            if (e.button !== 0) {
                return;
            }
            const textSelectionContainer = this.getTextSelectionContainer(e.target, element);
            if (this.verifyTarget && !this.verifyTarget(e, element) && !textSelectionContainer) {
                return;
            }
            // The drag-end `mouseup` and the post-drag click-swallow must land on whichever window the app is
            // in (the tab, or the Document PiP window) — otherwise a drag-select started in the PiP never ends
            // (mouseup fires on the PiP window, not the main document) and the selection sticks.
            const activeWindow = getAppWindow();
            const activeDocument = activeWindow.document;
            const seen = new Map();
            let selecting;
            const nativeTextAnchor = !this.isSelecting && textSelectionContainer ? {
                element,
                textElement: textSelectionContainer
            } : undefined;
            this.nativeTextSelection = nativeTextAnchor;
            let convertedNativeTextSelection = !nativeTextAnchor;
            // * the first element the drag has actually processed — everything belonging to its selection
            // * unit is not a second element
            let dragAnchor;
            /* let good = false;
            const {x, y} = e; */
            /* const bubbles = appImManager.bubbles;
            for(const mid in bubbles) {
              const bubble = bubbles[mid];
              bubble.addEventListener('mouseover', () => {
                console.log('mouseover');
              }, {once: true});
            } */
            let firstTarget = element;
            const processElement = (element, checkBetween = true) => {
                const mid = +element.dataset.mid;
                if (!mid || !element.dataset.peerId)
                    return;
                const peerId = element.dataset.peerId.toPeerId();
                if (!isInDOM(firstTarget)) {
                    firstTarget = element;
                }
                let seenElements = seen.get(peerId);
                if (!seenElements) {
                    seen.set(peerId, seenElements = new Map());
                }
                if (seenElements.has(mid)) {
                    return;
                }
                if (dragAnchor && this.isSameSelectionUnit(dragAnchor, element)) {
                    return;
                }
                const isSelected = this.isMidSelected(peerId, mid);
                if (selecting === undefined) {
                    // bubblesContainer.classList.add('no-select');
                    selecting = !isSelected;
                }
                seenElements.set(mid, element);
                dragAnchor !== null && dragAnchor !== void 0 ? dragAnchor : (dragAnchor = element);
                if ((selecting && !isSelected) || (!selecting && isSelected)) {
                    const seenLength = accumulateMapSet(seen);
                    if (this.toggleByElement && checkBetween) {
                        if (seenLength < 2) {
                            if (findUpAsChild(element, firstTarget)) {
                                firstTarget = element;
                            }
                        }
                        const elementsBetween = this.getElementsBetween(firstTarget, element);
                        // console.log(elementsBetween);
                        if (elementsBetween.length) {
                            elementsBetween.forEach((element) => {
                                processElement(element, false);
                            });
                        }
                    }
                    if (!this.selectedMids.size) {
                        if (seenLength === 2 && this.toggleByElement) {
                            for (const elements of seen.values()) {
                                for (const element of elements.values()) {
                                    this.toggleByElement(element, selecting);
                                }
                            }
                        }
                    }
                    else if (this.toggleByElement) {
                        this.toggleByElement(element, selecting);
                    }
                }
            };
            const convertNativeTextSelection = (currentElement) => {
                if (!nativeTextAnchor || convertedNativeTextSelection) {
                    return;
                }
                convertedNativeTextSelection = true;
                this.nativeTextSelection = undefined;
                cancelSelection();
                document.body.classList.add('no-select');
                if (nativeTextAnchor.element === currentElement || this.isSameSelectionUnit(nativeTextAnchor.element, currentElement)) {
                    this.toggleByElement(nativeTextAnchor.element);
                    return;
                }
                processElement(nativeTextAnchor.element);
                if (currentElement) {
                    processElement(currentElement);
                }
            };
            // const foundTargets: Map<HTMLElement, true> = new Map();
            let canceledSelection = false;
            const onMouseMove = (e) => {
                const element = this.getElementFromTarget(e.target);
                let convertedOnThisMove = false;
                if (!convertedNativeTextSelection) {
                    const sameSelectionUnit = !element ||
                        element === nativeTextAnchor.element ||
                        this.isSameSelectionUnit(nativeTextAnchor.element, element);
                    if (!sameSelectionUnit) {
                        convertNativeTextSelection(element);
                        convertedOnThisMove = true;
                    }
                    else if (this.getNativeTextSelectionState(nativeTextAnchor.textElement) === 'complete') {
                        convertNativeTextSelection(nativeTextAnchor.element);
                        convertedOnThisMove = true;
                    }
                    if (!convertedNativeTextSelection) {
                        return;
                    }
                }
                if (convertedOnThisMove) {
                    return;
                }
                if (!canceledSelection) {
                    cancelSelection();
                    canceledSelection = true;
                    document.body.classList.add('no-select');
                    // const chat = document.querySelector('.chat');
                    // chat.classList.add('no-select');
                }
                /* if(!good) {
                  if(Math.abs(e.x - x) > MIN_CLICK_MOVE || Math.abs(e.y - y) > MIN_CLICK_MOVE) {
                    good = true;
                  } else {
                    return;
                  }
                } */
                /* if(foundTargets.has(e.target as HTMLElement)) return;
                foundTargets.set(e.target as HTMLElement, true); */
                if (!element) {
                    // console.error('found no bubble', e);
                    return;
                }
                if (this.verifyMouseMoveTarget && !this.verifyMouseMoveTarget(e, element, selecting)) {
                    this.listenerSetter.removeManual(this.listenElement, 'mousemove', onMouseMove);
                    this.listenerSetter.removeManual(activeDocument, 'mouseup', onMouseUp, documentListenerOptions);
                    return;
                }
                processElement(element);
            };
            const onMouseUp = (e) => {
                if (!convertedNativeTextSelection && nativeTextAnchor) {
                    if (this.getNativeTextSelectionState(nativeTextAnchor.textElement) === 'complete') {
                        convertNativeTextSelection(nativeTextAnchor.element);
                    }
                    this.nativeTextSelection = undefined;
                }
                document.body.classList.remove('no-select');
                if (seen.size || convertedNativeTextSelection && nativeTextAnchor) {
                    attachClickEvent(activeWindow, cancelEvent, { capture: true, once: true, passive: false });
                }
                this.listenerSetter.removeManual(this.listenElement, 'mousemove', onMouseMove);
                if (seen.size || convertedNativeTextSelection && nativeTextAnchor) {
                    // ! CANCEL USER SELECTION !
                    cancelSelection();
                }
            };
            const documentListenerOptions = { once: true };
            this.listenerSetter.add(this.listenElement)('mousemove', onMouseMove);
            this.listenerSetter.add(activeDocument)('mouseup', onMouseUp, documentListenerOptions);
        };
        this.cancelSelection = (doNotAnimate) => {
            var _a;
            if (doNotAnimate)
                this.doNotAnimate = true;
            (_a = this.onCancelSelection) === null || _a === void 0 ? void 0 : _a.call(this);
            this.selectedMids.clear();
            this.nativeTextSelection = undefined;
            this.toggleSelection();
            cancelSelection();
            if (doNotAnimate)
                this.doNotAnimate = undefined;
        };
        safeAssign(this, options);
        this.navigationType = 'multiselect-' + randomLong();
    }
    getTextSelectionContainer(target, element) {
        if (!target || !element) {
            return;
        }
        const targetElement = target.nodeType === 1 ? target : target.parentElement;
        const textElement = targetElement === null || targetElement === void 0 ? void 0 : targetElement.closest('.message');
        if (!textElement || !element.contains(textElement) || !textElement.textContent.trim()) {
            return;
        }
        if (targetElement.closest('a, button, input, textarea, select, [role="button"], .attachment, .document, audio-element, .reaction, .bubble-beside-button, .bubble-hover-reaction, .time')) {
            return;
        }
        return textElement;
    }
    isTextSelectionTarget(target, element) {
        return !!this.getTextSelectionContainer(target, element);
    }
    getNativeTextSelectionState(textElement) {
        const selection = getAppWindow().getSelection && getAppWindow().getSelection();
        if (!selection || selection.rangeCount !== 1 || selection.isCollapsed) {
            return 'none';
        }
        const range = selection.getRangeAt(0);
        const containsBoundary = (container) => container === textElement || textElement.contains(container);
        if (!containsBoundary(range.startContainer) || !containsBoundary(range.endContainer)) {
            return 'outside';
        }
        const fullRange = textElement.ownerDocument.createRange();
        fullRange.selectNodeContents(textElement);
        const isComplete = range.cloneContents().textContent === fullRange.cloneContents().textContent &&
            range.toString().trim() === textElement.textContent.trim();
        return isComplete ? 'complete' : 'partial';
    }
    attachListeners(listenElement, listenerSetter) {
        if (this.listenElement) {
            this.listenerSetter.removeAll();
        }
        this.listenElement = listenElement;
        this.listenerSetter = listenerSetter;
        if (!listenElement) {
            if (this.navigationType) {
                getAppNavigationController().then((appNavigationController) => appNavigationController.removeByType(this.navigationType));
            }
            return;
        }
        if (IS_TOUCH_SUPPORTED) {
            listenerSetter.add(listenElement)('touchend', () => {
                if (!this.isSelecting)
                    return;
                this.selectedText = getSelectedText();
            });
            attachContextMenuListener({
                element: listenElement,
                callback: (e) => {
                    var _a;
                    if (this.isSelecting ||
                        e.target.closest('reaction-element') ||
                        (this.verifyTouchLongPress && !this.verifyTouchLongPress()))
                        return;
                    (_a = this.onTouchLongPress) === null || _a === void 0 ? void 0 : _a.call(this, e);
                    // * these two lines will fix instant text selection on iOS Safari
                    document.body.classList.add('no-select'); // * need no-select on body because chat-input transforms in channels
                    listenElement.addEventListener('touchend', (e) => {
                        cancelEvent(e); // ! this one will fix propagation to document loader button, etc
                        document.body.classList.remove('no-select');
                        // this.chat.bubbles.onBubblesClick(e);
                    }, { once: true, capture: true });
                    if (IS_MOBILE_SAFARI && IS_STANDALONE) {
                        listenElement.addEventListener('mousedown', cancelEvent, { once: true, capture: true });
                    }
                    cancelSelection();
                    cancelEvent(e);
                    const element = this.getElementFromTarget(e.target);
                    if (element) {
                        this.toggleByElement(element);
                    }
                },
                listenerSetter
            });
            return;
        }
        listenerSetter.add(listenElement)('mousedown', this.onMouseDown);
    }
    /**
     * Whether `element` is a part of the same selectable unit the drag has started on, and so must not
     * count as another element of the range
     */
    isSameSelectionUnit(anchor, element) {
        return false;
    }
    getElementsBetween(first, last) {
        if (first === last) {
            return [];
        }
        const firstRect = first.getBoundingClientRect();
        const lastRect = last.getBoundingClientRect();
        const difference = (firstRect.top - lastRect.top) || (firstRect.left - lastRect.left);
        const isHigher = difference < 0;
        const parent = findUpClassName(first, this.lookupBetweenParentClassName);
        if (!parent) {
            return [];
        }
        const elements = Array.from(parent.querySelectorAll(this.lookupBetweenElementsQuery));
        let firstIndex = elements.indexOf(first);
        let lastIndex = elements.indexOf(last);
        if (!isHigher) {
            [lastIndex, firstIndex] = [firstIndex, lastIndex];
        }
        const slice = elements.slice(firstIndex + 1, lastIndex);
        // console.log('getElementsBetween', first, last, slice, firstIndex, lastIndex, isHigher);
        return slice;
    }
    isElementShouldBeSelected(element) {
        return this.isMidSelected(element.dataset.peerId.toPeerId(), +element.dataset.mid);
    }
    appendCheckbox(element, checkboxField) {
        element.prepend(checkboxField.label);
    }
    toggleElementCheckbox(element, show) {
        const hasCheckbox = !!this.getCheckboxInputFromElement(element);
        if (show) {
            if (hasCheckbox) {
                return false;
            }
            const checkboxField = new CheckboxField({
                name: element.dataset.mid,
                round: true
            });
            // * if it is a render of new message
            if (this.isSelecting) { // ! avoid breaking animation on start
                if (this.isElementShouldBeSelected(element)) {
                    checkboxField.input.checked = true;
                    element.classList.add('is-selected');
                }
            }
            this.appendCheckbox(element, checkboxField);
        }
        else if (hasCheckbox) {
            this.getCheckboxInputFromElement(element).parentElement.remove();
            SetTransition({
                element,
                className: 'is-selected',
                forwards: false,
                duration: 200
            });
        }
        return true;
    }
    getCheckboxInputFromElement(element) {
        var _a;
        return ((_a = element.firstElementChild) === null || _a === void 0 ? void 0 : _a.tagName) === 'LABEL' &&
            element.firstElementChild.firstElementChild;
    }
    updateContainer() {
        return __awaiter(this, arguments, void 0, function* (forceSelection = false) {
            var _a;
            const size = this.selectedMids.size;
            if (!size && !forceSelection)
                return;
            let cantForward = !size;
            let cantDelete = !size;
            const cantSend = !size;
            for (const [peerId, mids] of this.selectedMids) {
                const storageKey = this.getStorageKey(peerId);
                const r = yield this.managers.appMessagesManager.cantForwardDeleteMids(storageKey, Array.from(mids));
                cantForward || (cantForward = r.cantForward);
                cantDelete || (cantDelete = r.cantDelete);
                if (cantForward && cantDelete)
                    break;
            }
            (_a = this.onUpdateContainer) === null || _a === void 0 ? void 0 : _a.call(this, cantForward, cantDelete, cantSend);
        });
    }
    getStorageKey(peerId) {
        return `${peerId}_${this.isScheduled ? 'scheduled' : 'history'}`;
    }
    getSelectedMids() {
        return flatten([...this.selectedMids.values()].map((set) => [...set])).sort((a, b) => a - b);
    }
    getSelectedMessages() {
        const selectedMessagesPromises = [];
        this.selectedMids.forEach((mids, peerId) => {
            const storageKey = this.getStorageKey(peerId);
            const p = Array.from(mids).map((mid) => this.managers.appMessagesManager.getMessageFromStorage(storageKey, mid));
            selectedMessagesPromises.push(...p);
        });
        return Promise.all(selectedMessagesPromises);
    }
    toggleSelection(toggleCheckboxes = true, forceSelection = false) {
        var _a;
        const wasSelecting = this.isSelecting;
        const size = this.selectedMids.size;
        this.isSelecting = !!size || forceSelection;
        if (wasSelecting === this.isSelecting)
            return false;
        this.dispatchEvent('toggle', this.isSelecting);
        if (!IS_TOUCH_SUPPORTED) {
            this.listenElement.classList.toggle('no-select', this.isSelecting);
            if (wasSelecting) {
                // ! CANCEL USER SELECTION !
                cancelSelection();
            }
        } /*  else {
          if(!wasSelecting) {
            bubblesContainer.classList.add('no-select');
            setTimeout(() => {
              cancelSelection();
              bubblesContainer.classList.remove('no-select');
              cancelSelection();
            }, 100);
          }
        } */
        blurActiveElement();
        const forwards = !!size || forceSelection;
        const toggleResult = (_a = this.onToggleSelection) === null || _a === void 0 ? void 0 : _a.call(this, forwards, !this.doNotAnimate);
        if (!IS_MOBILE_SAFARI) {
            getAppNavigationController().then((appNavigationController) => {
                if (forwards) {
                    appNavigationController.pushItem({
                        type: this.navigationType,
                        onPop: () => {
                            this.cancelSelection();
                        }
                    });
                }
                else {
                    appNavigationController.removeByType(this.navigationType);
                }
            });
        }
        if (forceSelection) {
            (toggleResult || Promise.resolve()).then(() => this.updateContainer(forceSelection));
        }
        return true;
    }
    cleanup() {
        this.doNotAnimate = true;
        this.selectedMids.clear();
        this.toggleSelection(false);
        this.doNotAnimate = undefined;
    }
    updateElementSelection(element, isSelected) {
        this.toggleElementCheckbox(element, true);
        const input = this.getCheckboxInputFromElement(element);
        input.checked = isSelected;
        this.toggleSelection();
        this.updateContainer();
        SetTransition({
            element,
            className: 'is-selected',
            forwards: isSelected,
            duration: 200
        });
    }
    isMidSelected(peerId, mid) {
        const set = this.selectedMids.get(peerId);
        return !!(set === null || set === void 0 ? void 0 : set.has(mid));
    }
    length() {
        return accumulateMapSet(this.selectedMids);
    }
    toggleMid(peerId, mid, unselect) {
        let set = this.selectedMids.get(peerId);
        if (unselect || (unselect === undefined && (set === null || set === void 0 ? void 0 : set.has(mid)))) {
            if (set) {
                set.delete(mid);
                if (!set.size) {
                    this.selectedMids.delete(peerId);
                }
            }
        }
        else {
            // const diff = rootScope.config.forwarded_count_max - this.length() - 1;
            // if(diff < 0) {
            //   toast(I18n.format('Chat.Selection.LimitToast', true));
            //   return false;
            //   /* const it = this.selectedMids.values();
            //   do {
            //     const mid = it.next().value;
            //     const mounted = this.appImManager.getMountedBubble(mid);
            //     if(mounted) {
            //       this.toggleByBubble(mounted.bubble);
            //     } else {
            //       const mids = this.appMessagesManager.getMidsByMid(mid);
            //       for(const mid of mids) {
            //         this.selectedMids.delete(mid);
            //       }
            //     }
            //   } while(this.selectedMids.size > MAX_SELECTION_LENGTH); */
            // }
            if (!set) {
                set = new Set();
                this.selectedMids.set(peerId, set);
            }
            set.add(mid);
        }
        return true;
    }
    /**
     * ! Call this method only to handle deleted messages
     */
    deleteSelectedMids(peerId, mids, batch) {
        const set = this.selectedMids.get(peerId);
        if (!set) {
            return;
        }
        mids.forEach((mid) => {
            set.delete(mid);
        });
        if (!set.size) {
            this.selectedMids.delete(peerId);
        }
        const after = () => {
            this.updateContainer();
            this.toggleSelection();
        };
        if (!batch)
            after();
        return after;
    }
}
export class SearchSelection extends AppSelection {
    constructor(searchSuper, managers, listenerSetter) {
        super({
            managers,
            verifyTarget: (e, target) => !!target && this.isSelecting,
            getElementFromTarget: (target) => findUpClassName(target, 'search-super-item'),
            targetLookupClassName: 'search-super-item',
            lookupBetweenParentClassName: 'tabs-tab',
            lookupBetweenElementsQuery: '.search-super-item'
        });
        this.searchSuper = searchSuper;
        this.toggleByElement = (element, selected) => {
            const mid = +element.dataset.mid;
            const peerId = element.dataset.peerId.toPeerId();
            const isSelected = this.isMidSelected(peerId, mid);
            if (selected !== undefined && selected === isSelected) {
                return;
            }
            if (!this.toggleMid(peerId, mid)) {
                return;
            }
            this.updateElementSelection(element, this.isMidSelected(peerId, mid));
        };
        this.onUpdateContainer = (cantForward, cantDelete) => {
            const length = this.length();
            replaceContent(this.selectionCountEl, i18n('messages', [length]));
            this.selectionGotoBtn.classList.toggle('hide', length !== 1);
            this.selectionForwardBtn.classList.toggle('hide', cantForward);
            this.selectionDeleteBtn && this.selectionDeleteBtn.classList.toggle('hide', cantDelete);
        };
        this.onToggleSelection = (forwards, animate) => {
            SetTransition({
                element: this.searchSuper.navScrollableContainer,
                className: 'is-selecting',
                forwards,
                duration: animate ? 200 : 0,
                onTransitionEnd: () => {
                    var _a;
                    if (!this.isSelecting) {
                        (_a = this.containerListenerSetter) === null || _a === void 0 ? void 0 : _a.removeAll();
                        this.containerListenerSetter = null;
                        this.selectionContainer.remove();
                        this.selectionContainer =
                            this.selectionForwardBtn =
                                this.selectionDeleteBtn =
                                    null;
                        this.selectedText = undefined;
                    }
                }
            });
            SetTransition({
                element: this.searchSuper.container,
                className: 'is-selecting',
                forwards,
                duration: 200
            });
            if (this.isSelecting) {
                if (!this.selectionContainer) {
                    const BASE_CLASS = 'search-super-selection';
                    this.selectionContainer = document.createElement('div');
                    this.selectionContainer.classList.add(BASE_CLASS + '-container');
                    this.containerListenerSetter = new ListenerSetter();
                    const btnCancel = ButtonIcon(`close ${BASE_CLASS}-cancel`, { noRipple: true });
                    attachClickEvent(btnCancel, () => this.cancelSelection(), { listenerSetter: this.containerListenerSetter, once: true });
                    this.selectionCountEl = document.createElement('div');
                    this.selectionCountEl.classList.add(BASE_CLASS + '-count');
                    const attachClickOptions = { listenerSetter: this.containerListenerSetter };
                    this.selectionGotoBtn = ButtonIcon(`message ${BASE_CLASS}-goto`);
                    attachClickEvent(this.selectionGotoBtn, () => {
                        const peerId = [...this.selectedMids.keys()][0];
                        const mid = [...this.selectedMids.get(peerId)][0];
                        this.cancelSelection();
                        import('@lib/appImManager').then(({ default: appImManager }) => {
                            appImManager.setInnerPeer({
                                peerId,
                                lastMsgId: mid,
                                threadId: this.searchSuper.mediaTab.type === 'saved' ? this.searchSuper.searchContext.peerId : this.searchSuper.searchContext.threadId
                            });
                        });
                    }, attachClickOptions);
                    this.selectionForwardBtn = ButtonIcon(`forward ${BASE_CLASS}-forward`);
                    attachClickEvent(this.selectionForwardBtn, () => {
                        const obj = {};
                        for (const [fromPeerId, mids] of this.selectedMids) {
                            obj[fromPeerId] = Array.from(mids).sort((a, b) => a - b);
                        }
                        showForwardMessagesPopup(obj, () => {
                            this.cancelSelection();
                        });
                    }, attachClickOptions);
                    if (this.isPrivate) {
                        this.selectionDeleteBtn = ButtonIcon(`delete danger ${BASE_CLASS}-delete`);
                        attachClickEvent(this.selectionDeleteBtn, () => {
                            const peerId = this.searchSuper.searchContext.peerId;
                            showDeleteMessagesPopup(peerId, this.getSelectedMids(), ChatType.Chat, () => {
                                this.cancelSelection();
                            });
                        }, attachClickOptions);
                    }
                    this.selectionContainer.append(...[
                        btnCancel,
                        this.selectionCountEl,
                        this.selectionGotoBtn,
                        this.selectionForwardBtn,
                        this.selectionDeleteBtn
                    ].filter(Boolean));
                    const transitionElement = this.selectionContainer;
                    transitionElement.style.opacity = '0';
                    this.searchSuper.navScrollableContainer.append(transitionElement);
                    void transitionElement.offsetLeft; // reflow
                    transitionElement.style.opacity = '';
                }
            }
        };
        this.isPrivate = !searchSuper.showSender;
        !IS_TOUCH_SUPPORTED && this.attachListeners(searchSuper.container, listenerSetter);
    }
    /* public appendCheckbox(element: HTMLElement, checkboxField: CheckboxField) {
      checkboxField.label.classList.add('bubble-select-checkbox');
  
      if(element.classList.contains('document') || element.tagName === 'AUDIO-ELEMENT') {
        element.querySelector('.document, audio-element').append(checkboxField.label);
      } else {
        super.appendCheckbox(bubble, checkboxField);
      }
    } */
    toggleSelection(toggleCheckboxes = true, forceSelection = false) {
        const ret = super.toggleSelection(toggleCheckboxes, forceSelection);
        if (ret && toggleCheckboxes) {
            const elements = Array.from(this.searchSuper.tabsContainer.querySelectorAll('.search-super-item'));
            elements.forEach((element) => {
                this.toggleElementCheckbox(element, this.isSelecting);
            });
        }
        return ret;
    }
}
export default class ChatSelection extends AppSelection {
    get isReportSelection() {
        return !!this.reportSelectionData;
    }
    constructor(chat, bubbles, input, managers) {
        super({
            managers,
            getElementFromTarget: (target) => findUpClassName(target, 'grouped-item') || findUpClassName(target, 'bubble'),
            verifyTarget: (e, target) => {
                // LEFT BUTTON
                // проверка внизу нужна для того, чтобы не активировать селект если target потомок .bubble
                const bad = !this.selectedMids.size &&
                    !this.isTextSelectionTarget(e.target, target) &&
                    !e.target.classList.contains('bubble') &&
                    !e.target.classList.contains('document-selection') &&
                    target;
                return !bad;
            },
            verifyMouseMoveTarget: (e, element, selecting) => {
                const bad = e.target !== element &&
                    !e.target.classList.contains('document-selection') &&
                    selecting === undefined &&
                    !this.selectedMids.size &&
                    !this.nativeTextSelection;
                return !bad;
            },
            verifyTouchLongPress: () => !this.chat.input.recording,
            targetLookupClassName: 'bubble',
            lookupBetweenParentClassName: 'bubbles-inner',
            lookupBetweenElementsQuery: '.bubble:not(.is-multiple-documents), .grouped-item',
            onTouchLongPress: () => {
                const { replySwipeHandler } = this.chat.bubbles;
                replySwipeHandler === null || replySwipeHandler === void 0 ? void 0 : replySwipeHandler.reset();
            }
        });
        this.chat = chat;
        this.bubbles = bubbles;
        this.input = input;
        this.toggleByElement = (bubble, selected) => {
            if (!this.canSelectBubble(bubble))
                return;
            const mid = +bubble.dataset.mid;
            const peerId = bubble.dataset.peerId.toPeerId();
            const isGrouped = bubble.classList.contains('is-grouped');
            if (isGrouped) {
                if (selected !== undefined && setAlbumItemsSelection({
                    album: bubble,
                    selected,
                    getGroupedItems: (album) => this.bubbles.getBubbleGroupedItems(album),
                    setElementSelection: (element, selected) => this.toggleByElement(element, selected)
                })) {
                    return;
                }
                if (!this.isGroupedBubbleSelected(bubble)) {
                    const set = this.selectedMids.get(peerId);
                    if (set) {
                        // const mids = await this.chat.getMidsByMid(mid);
                        const mids = this.getMidsFromGroupContainer(bubble);
                        mids.forEach(({ mid }) => set.delete(mid));
                    }
                }
                /* const promises =  */ this.bubbles.getBubbleGroupedItems(bubble).map((item) => this.toggleByElement(item));
                // await Promise.all(promises);
                return;
            }
            const isSelected = this.isMidSelected(peerId, mid);
            if (selected !== undefined && selected === isSelected) {
                return;
            }
            if (!this.toggleMid(peerId, mid)) {
                return;
            }
            this.refreshSelectionGroup();
            const isGroupedItem = bubble.classList.contains('grouped-item');
            if (isGroupedItem) {
                const groupContainer = findUpClassName(bubble, 'bubble');
                const isGroupedSelected = this.isGroupedBubbleSelected(groupContainer);
                const isGroupedMidsSelected = this.isGroupedMidsSelected(groupContainer);
                const willChange = isGroupedMidsSelected || isGroupedSelected;
                if (willChange) {
                    this.updateElementSelection(groupContainer, isGroupedMidsSelected);
                }
            }
            this.updateElementSelection(bubble, this.isMidSelected(peerId, mid));
        };
        this.onToggleSelection = (forwards, animate) => __awaiter(this, void 0, void 0, function* () {
            // Every plate is the same width now, so this just cross-fades.
            yield this.chat.input.center(animate);
            SetTransition({
                element: this.input.chatInput,
                className: 'is-selecting',
                forwards,
                duration: animate ? 200 : 0
            });
            SetTransition({
                element: this.listenElement,
                className: 'is-selecting',
                forwards,
                duration: animate ? 200 : 0,
                onTransitionEnd: () => {
                    if (!this.isSelecting) {
                        this.removeSelectionContainer();
                        this.selectedText = undefined;
                    }
                }
            });
            // * the plate layout depends on the mode — rebuild it if the mode has changed
            if (this.isSelecting &&
                this.selectionContainer &&
                this.selectionContainerForReport !== !!this.isReportSelection) {
                this.removeSelectionContainer();
            }
            if (this.isSelecting && !this.selectionContainer) {
                this.selectionContainerForReport = !!this.isReportSelection;
                this.selectionInputWrapper = document.createElement('div');
                this.selectionInputWrapper.classList.add('chat-input-wrapper', 'selection-wrapper');
                this.containerListenerSetter = new ListenerSetter();
                const attachClickOptions = { listenerSetter: this.containerListenerSetter };
                this.selectionCountEl = document.createElement('div');
                this.selectionCountEl.classList.add('selection-container-count');
                if (this.isReportSelection) {
                    // * report-selection mode (tdesktop's choose-for-report): cancel on the left,
                    // * a "Report N Messages" action in the centre, nothing on the right
                    const cancelBtn = ButtonIcon('close selection-container-close');
                    attachClickEvent(cancelBtn, () => this.cancelSelection(), attachClickOptions);
                    this.selectionReportBtn = Button('btn-primary btn-transparent text-bold chat-input-plate-button selection-container-report');
                    this.selectionReportBtn.append(this.selectionCountEl);
                    attachClickEvent(this.selectionReportBtn, () => {
                        const mids = this.getSelectedMids();
                        const data = this.reportSelectionData;
                        if (!mids.length || !data) {
                            return;
                        }
                        showReportMessagesPopup(this.chat.peerId, mids, data.option, data.text, () => {
                            this.cancelSelection();
                        });
                    }, attachClickOptions);
                    this.selectionContainer = ChatInputPlate({
                        class: 'selection-container',
                        left: cancelBtn,
                        center: this.selectionReportBtn
                    });
                }
                else {
                    // Centre slot — the "N selected" count, styled as a transparent button;
                    // tapping it clears the selection.
                    const countButton = Button('btn-primary btn-transparent text-bold chat-input-plate-button');
                    countButton.append(this.selectionCountEl);
                    attachClickEvent(countButton, () => this.cancelSelection(), attachClickOptions);
                    // Left slot — delete.
                    this.selectionDeleteBtn = ButtonIcon('delete danger selection-container-delete');
                    attachClickEvent(this.selectionDeleteBtn, () => {
                        showDeleteMessagesPopup(this.chat.peerId, this.getSelectedMids(), this.chat.type, () => {
                            this.cancelSelection();
                        });
                    }, attachClickOptions);
                    // Right slot — forward (or "send now" for scheduled messages).
                    let rightButton;
                    if (this.chat.type === ChatType.Scheduled) {
                        rightButton = this.selectionSendNowBtn = ButtonIcon('send2 selection-container-send');
                        attachClickEvent(this.selectionSendNowBtn, () => {
                            showSendNowPopup(this.chat.peerId, [...this.selectedMids.get(this.chat.peerId)], () => {
                                this.cancelSelection();
                            });
                        }, attachClickOptions);
                    }
                    else {
                        rightButton = this.selectionForwardBtn = ButtonIcon('forward selection-container-forward');
                        attachClickEvent(this.selectionForwardBtn, () => {
                            const obj = {};
                            for (const [fromPeerId, mids] of this.selectedMids) {
                                obj[fromPeerId] = Array.from(mids).sort((a, b) => a - b);
                            }
                            showForwardMessagesPopup(obj, () => {
                                this.cancelSelection();
                            });
                        }, attachClickOptions);
                    }
                    this.selectionContainer = ChatInputPlate({
                        class: 'selection-container',
                        left: this.selectionDeleteBtn,
                        center: countButton,
                        right: rightButton
                    });
                }
                this.selectionInputWrapper.style.opacity = '0';
                this.selectionInputWrapper.append(this.selectionContainer);
                this.input.inputContainer.append(this.selectionInputWrapper);
                void this.selectionInputWrapper.offsetLeft; // reflow
                this.selectionInputWrapper.style.opacity = '';
            }
        });
        this.onUpdateContainer = (cantForward, cantDelete, cantSend) => {
            var _a, _b, _c, _d;
            if (!this.selectionCountEl) {
                return;
            }
            const length = this.length();
            if (this.selectionContainerForReport) {
                replaceContent(this.selectionCountEl, length ? i18n('Report2MessagesCount', [length]) : i18n('Chat.Menu.SelectMessages'));
            }
            else {
                replaceContent(this.selectionCountEl, i18n('messages', [length]));
            }
            (_a = this.selectionSendNowBtn) === null || _a === void 0 ? void 0 : _a.toggleAttribute('disabled', cantSend);
            (_b = this.selectionForwardBtn) === null || _b === void 0 ? void 0 : _b.toggleAttribute('disabled', cantForward);
            (_c = this.selectionDeleteBtn) === null || _c === void 0 ? void 0 : _c.toggleAttribute('disabled', cantDelete);
            (_d = this.selectionReportBtn) === null || _d === void 0 ? void 0 : _d.toggleAttribute('disabled', !length);
        };
        this.onCancelSelection = () => __awaiter(this, void 0, void 0, function* () {
            this.reportSelectionData = undefined;
            // return;
            // const promises: Promise<HTMLElement>[] = [];
            // for(const [peerId, mids] of this.selectedMids) {
            //   for(const mid of mids) {
            //     promises.push(this.bubbles.getMountedBubble(mid).then((m) => m?.bubble));
            //   }
            // }
            // const bubbles = filterUnique((await Promise.all(promises)).filter(Boolean));
            // bubbles.forEach((bubble) => {
            //   this.toggleByElement(bubble);
            // });
        });
    }
    isSameSelectionUnit(anchor, element) {
        return isSameGroupedSelectionUnit(anchor, element);
    }
    getElementsBetween(first, last) {
        const elements = super.getElementsBetween(first, last);
        if (first === last) {
            // * there is no range yet — expanding the endpoints here would pull in the whole album
            return elements;
        }
        return expandAlbumSelectionRange({
            first,
            last,
            elements,
            getGroupedItems: (bubble) => this.bubbles.getBubbleGroupedItems(bubble)
        });
    }
    appendCheckbox(bubble, checkboxField) {
        checkboxField.label.classList.add('bubble-select-checkbox');
        if (bubble.classList.contains('document-container')) {
            bubble.querySelector('.document, audio-element').append(checkboxField.label);
        }
        else {
            super.appendCheckbox(bubble, checkboxField);
        }
    }
    enterReportSelection(data) {
        if (this.isSelecting) {
            // * an unrelated active selection must not become the report payload — start fresh
            this.cancelSelection(true);
        }
        this.reportSelectionData = data;
        if (!this.toggleSelection(true, true)) {
            // * the previous plate can survive the synchronous cancel — rebuild it for the report mode
            Promise.resolve(this.onToggleSelection(true, !this.doNotAnimate))
                .then(() => this.updateContainer(true));
        }
    }
    cleanup() {
        this.reportSelectionData = undefined;
        super.cleanup();
    }
    updateContainer() {
        const _super = Object.create(null, {
            updateContainer: { get: () => super.updateContainer }
        });
        return __awaiter(this, arguments, void 0, function* (forceSelection = false) {
            if (this.isReportSelection) {
                // * no forward/delete state to compute — only the count matters here
                this.onUpdateContainer(true, true, true);
                return;
            }
            return _super.updateContainer.call(this, forceSelection);
        });
    }
    toggleSelection(toggleCheckboxes = true, forceSelection = false) {
        // * while choosing messages to report, the selection survives reaching zero
        // * selected — the mode ends only via cancel or a sent report
        const ret = super.toggleSelection(toggleCheckboxes, forceSelection || this.isReportSelection);
        if (ret && !this.isSelecting) {
            this.reportSelectionData = undefined;
            this.refreshSelectionGroup();
        }
        if (ret && toggleCheckboxes) {
            const history = this.bubbles.getRenderedHistory('asc');
            for (const fullMid of history) {
                if (this.bubbles.skippedMids.has(fullMid)) {
                    continue;
                }
                const bubble = this.bubbles.getBubble(fullMid);
                this.toggleElementCheckbox(bubble, this.isSelecting);
            }
        }
        return ret;
    }
    toggleElementCheckbox(bubble, show) {
        if (show && !this.canSelectBubble(bubble))
            return;
        const ret = super.toggleElementCheckbox(bubble, show);
        if (ret) {
            const isGrouped = bubble.classList.contains('is-grouped');
            if (isGrouped) {
                this.bubbles.getBubbleGroupedItems(bubble).forEach((item) => this.toggleElementCheckbox(item, show));
            }
        }
        return ret;
    }
    isElementShouldBeSelected(element) {
        const isGrouped = element.classList.contains('is-grouped');
        return super.isElementShouldBeSelected(element) && (!isGrouped || this.isGroupedMidsSelected(element));
    }
    isGroupedBubbleSelected(bubble) {
        const groupedCheckboxInput = this.getCheckboxInputFromElement(bubble);
        return groupedCheckboxInput === null || groupedCheckboxInput === void 0 ? void 0 : groupedCheckboxInput.checked;
    }
    getMidsFromGroupContainer(groupContainer) {
        const elements = this.chat.bubbles.getBubbleGroupedItems(groupContainer);
        if (!elements.length) {
            elements.push(groupContainer);
        }
        return elements.map((element) => {
            return {
                mid: +element.dataset.mid,
                peerId: element.dataset.peerId.toPeerId()
            };
        });
    }
    isGroupedMidsSelected(groupContainer) {
        const mids = this.getMidsFromGroupContainer(groupContainer);
        const selectedMids = mids.filter(({ peerId, mid }) => this.isMidSelected(peerId, mid));
        return mids.length === selectedMids.length;
    }
    getCheckboxInputFromElement(bubble) {
        /* let perf = performance.now();
        let checkbox = bubble.firstElementChild.tagName === 'LABEL' && bubble.firstElementChild.firstElementChild as HTMLInputElement;
        console.log('getCheckboxInputFromBubble firstElementChild time:', performance.now() - perf);
    
        perf = performance.now();
        checkbox = bubble.querySelector('label input');
        console.log('getCheckboxInputFromBubble querySelector time:', performance.now() - perf); */
        /* let perf = performance.now();
        let contains = bubble.classList.contains('document-container');
        console.log('getCheckboxInputFromBubble classList time:', performance.now() - perf);
    
        perf = performance.now();
        contains = bubble.className.includes('document-container');
        console.log('getCheckboxInputFromBubble className time:', performance.now() - perf); */
        return bubble.classList.contains('document-container') ?
            bubble.querySelector('label input') :
            super.getCheckboxInputFromElement(bubble);
    }
    canSelectBubble(bubble) {
        return bubble &&
            !bubble.classList.contains('service') &&
            !bubble.classList.contains('is-outgoing') &&
            !bubble.classList.contains('is-error') &&
            !bubble.classList.contains('bubble-first') &&
            !bubble.classList.contains('avoid-selection') &&
            isSameMessageSelectionGroup(this.selectedMids, bubble.classList.contains('is-ephemeral'));
    }
    refreshSelectionGroup() {
        const isEphemeral = getMessageSelectionGroup(this.selectedMids);
        const groups = new Map();
        const history = this.bubbles.getRenderedHistory('asc');
        for (const fullMid of history) {
            if (this.bubbles.skippedMids.has(fullMid)) {
                continue;
            }
            const bubble = this.bubbles.getBubble(fullMid);
            if (!bubble) {
                continue;
            }
            const isCompatible = isEphemeral === undefined ||
                isEphemeral === bubble.classList.contains('is-ephemeral');
            bubble.classList.toggle('selection-group-incompatible', !isCompatible);
            if (this.isSelecting) {
                this.toggleElementCheckbox(bubble, isCompatible);
            }
            const group = findUpClassName(bubble, 'bubbles-group');
            if (group) {
                groups.set(group, !!groups.get(group) || isCompatible);
            }
        }
        for (const [group, hasCompatibleBubble] of groups) {
            group.classList.toggle('selection-group-incompatible', !hasCompatibleBubble);
        }
    }
    removeSelectionContainer() {
        var _a;
        (_a = this.containerListenerSetter) === null || _a === void 0 ? void 0 : _a.removeAll();
        this.containerListenerSetter = null;
        this.selectionInputWrapper.remove();
        this.selectionInputWrapper =
            this.selectionContainer =
                this.selectionCountEl =
                    this.selectionSendNowBtn =
                        this.selectionForwardBtn =
                            this.selectionDeleteBtn =
                                this.selectionReportBtn =
                                    null;
        this.selectionContainerForReport = undefined;
    }
}
