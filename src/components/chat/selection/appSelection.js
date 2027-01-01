import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import CheckboxField from '@components/checkboxField';
import SetTransition from '@components/singleTransition';
import {IS_MOBILE_SAFARI} from '@environment/userAgent';
import findUpClassName from '@helpers/dom/findUpClassName';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import cancelEvent from '@helpers/dom/cancelEvent';
import {getAppWindow} from '@helpers/appWindow';
import cancelSelection from '@helpers/dom/cancelSelection';
import getSelectedText from '@helpers/dom/getSelectedText';
import isInDOM from '@helpers/dom/isInDOM';
import {randomLong} from '@helpers/random';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import findUpAsChild from '@helpers/dom/findUpAsChild';
import EventListenerBase from '@helpers/eventListenerBase';
import safeAssign from '@helpers/object/safeAssign';
import {attachContextMenuListener} from '@helpers/dom/attachContextMenuListener';
import flatten from '@helpers/array/flatten';
import IS_STANDALONE from '@environment/standalone';
import {accumulateMapSet, getAppNavigationController} from '@components/chat/selection/shared';
import backend from '@backend';

export default class AppSelection extends EventListenerBase {
  constructor(options) {
    super(false);
    this.selectedMids = new Map();
    this.isSelecting = false;
    this.nativeTextSelection = undefined;
    this.onMouseDown = (e) => {
      const element = findUpClassName(e.target, this.targetLookupClassName);
      if(e.button !== 0) {
        return;
      }
      const textSelectionContainer = this.getTextSelectionContainer(e.target, element);
      if(this.verifyTarget && !this.verifyTarget(e, element) && !textSelectionContainer) {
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
      let firstTarget = element;
      const processElement = (element, checkBetween = true) => {
        const mid = +element.dataset.mid;
        if(!mid || !element.dataset.peerId) {
          return;
        }
        const peerId = element.dataset.peerId.toPeerId();
        if(!isInDOM(firstTarget)) {
          firstTarget = element;
        }
        let seenElements = seen.get(peerId);
        if(!seenElements) {
          seen.set(peerId, seenElements = new Map());
        }
        if(seenElements.has(mid)) {
          return;
        }
        if(dragAnchor && this.isSameSelectionUnit(dragAnchor, element)) {
          return;
        }
        const isSelected = this.isMidSelected(peerId, mid);
        if(selecting === undefined) {
          selecting = !isSelected;
        }
        seenElements.set(mid, element);
        dragAnchor ??= element;
        if((selecting && !isSelected) || (!selecting && isSelected)) {
          const seenLength = accumulateMapSet(seen);
          if(this.toggleByElement && checkBetween) {
            if(seenLength < 2) {
              if(findUpAsChild(element, firstTarget)) {
                firstTarget = element;
              }
            }
            const elementsBetween = this.getElementsBetween(firstTarget, element);
            if(elementsBetween.length) {
              elementsBetween.forEach((element) => {
                processElement(element, false);
              });
            }
          }
          if(!this.selectedMids.size) {
            if(seenLength === 2 && this.toggleByElement) {
              for(const elements of seen.values()) {
                for(const element of elements.values()) {
                  this.toggleByElement(element, selecting);
                }
              }
            }
          } else if(this.toggleByElement) {
            this.toggleByElement(element, selecting);
          }
        }
      };
      const convertNativeTextSelection = (currentElement) => {
        if(!nativeTextAnchor || convertedNativeTextSelection) {
          return;
        }
        convertedNativeTextSelection = true;
        this.nativeTextSelection = undefined;
        cancelSelection();
        document.body.classList.add('no-select');
        if(nativeTextAnchor.element === currentElement || this.isSameSelectionUnit(nativeTextAnchor.element, currentElement)) {
          this.toggleByElement(nativeTextAnchor.element);
          return;
        }
        processElement(nativeTextAnchor.element);
        if(currentElement) {
          processElement(currentElement);
        }
      };
      let canceledSelection = false;
      const onMouseMove = (e) => {
        const element = this.getElementFromTarget(e.target);
        let convertedOnThisMove = false;
        if(!convertedNativeTextSelection) {
          const sameSelectionUnit = !element ||
            element === nativeTextAnchor.element ||
            this.isSameSelectionUnit(nativeTextAnchor.element, element);
          if(!sameSelectionUnit) {
            convertNativeTextSelection(element);
            convertedOnThisMove = true;
          } else if(this.getNativeTextSelectionState(nativeTextAnchor.textElement) === 'complete') {
            convertNativeTextSelection(nativeTextAnchor.element);
            convertedOnThisMove = true;
          }
          if(!convertedNativeTextSelection) {
            return;
          }
        }
        if(convertedOnThisMove) {
          return;
        }
        if(!canceledSelection) {
          cancelSelection();
          canceledSelection = true;
          document.body.classList.add('no-select');
        }
        if(!element) {
          return;
        }
        if(this.verifyMouseMoveTarget && !this.verifyMouseMoveTarget(e, element, selecting)) {
          this.listenerSetter.removeManual(this.listenElement, 'mousemove', onMouseMove);
          this.listenerSetter.removeManual(activeDocument, 'mouseup', onMouseUp, documentListenerOptions);
          return;
        }
        processElement(element);
      };
      const onMouseUp = () => {
        if(!convertedNativeTextSelection && nativeTextAnchor) {
          if(this.getNativeTextSelectionState(nativeTextAnchor.textElement) === 'complete') {
            convertNativeTextSelection(nativeTextAnchor.element);
          }
          this.nativeTextSelection = undefined;
        }
        document.body.classList.remove('no-select');
        if(seen.size || (convertedNativeTextSelection && nativeTextAnchor)) {
          let detachCancelClick;
          const cleanupCancelClick = () => {
            detachCancelClick?.();
            detachCancelClick = undefined;
            activeWindow.removeEventListener('mousedown', cleanupCancelClick, true);
          };
          detachCancelClick = attachClickEvent(activeWindow, (e) => {
            cleanupCancelClick();
            cancelEvent(e);
          }, {capture: true, once: true, passive: false, ignoreMove: true});
          activeWindow.addEventListener('mousedown', cleanupCancelClick, {capture: true, once: true});
          setTimeout(cleanupCancelClick, 0);
        }
        this.listenerSetter.removeManual(this.listenElement, 'mousemove', onMouseMove);
        if(seen.size || (convertedNativeTextSelection && nativeTextAnchor)) {
          // ! CANCEL USER SELECTION !
          cancelSelection();
        }
      };
      const documentListenerOptions = {once: true};
      this.listenerSetter.add(this.listenElement)('mousemove', onMouseMove);
      this.listenerSetter.add(activeDocument)('mouseup', onMouseUp, documentListenerOptions);
    };
    this.cancelSelection = (doNotAnimate) => {
      if(doNotAnimate) {
        this.doNotAnimate = true;
      }
      this.onCancelSelection?.();
      this.selectedMids.clear();
      this.nativeTextSelection = undefined;
      this.toggleSelection();
      cancelSelection();
      if(doNotAnimate) {
        this.doNotAnimate = undefined;
      }
    };
    safeAssign(this, options);
    this.navigationType = 'multiselect-' + randomLong();
  }

  getTextSelectionContainer(target, element) {
    if(!target || !element) {
      return;
    }
    const targetElement = target.nodeType === 1 ? target : target.parentElement;
    const textElement = targetElement?.closest('.message');
    if(!textElement || !element.contains(textElement) || !textElement.textContent.trim()) {
      return;
    }
    if(targetElement.closest('a, button, input, textarea, select, [role="button"], .attachment, .document, audio-element, .reaction, .bubble-beside-button, .bubble-hover-reaction, .bubble-hover-reply, .time')) {
      return;
    }
    return textElement;
  }

  isTextSelectionTarget(target, element) {
    return !!this.getTextSelectionContainer(target, element);
  }

  getNativeTextSelectionState(textElement) {
    const selection = getAppWindow().getSelection && getAppWindow().getSelection();
    if(!selection || selection.rangeCount !== 1 || selection.isCollapsed) {
      return 'none';
    }
    const range = selection.getRangeAt(0);
    const containsBoundary = (container) => container === textElement || textElement.contains(container);
    if(!containsBoundary(range.startContainer) || !containsBoundary(range.endContainer)) {
      return 'outside';
    }
    const fullRange = textElement.ownerDocument.createRange();
    fullRange.selectNodeContents(textElement);
    const isComplete = range.cloneContents().textContent === fullRange.cloneContents().textContent &&
      range.toString().trim() === textElement.textContent.trim();
    return isComplete ? 'complete' : 'partial';
  }

  attachListeners(listenElement, listenerSetter) {
    if(this.listenElement) {
      this.listenerSetter.removeAll();
    }
    this.listenElement = listenElement;
    this.listenerSetter = listenerSetter;
    if(!listenElement) {
      if(this.navigationType) {
        getAppNavigationController().then((appNavigationController) => appNavigationController.removeByType(this.navigationType));
      }
      return;
    }
    if(IS_TOUCH_SUPPORTED) {
      listenerSetter.add(listenElement)('touchend', () => {
        if(!this.isSelecting) {
          return;
        }
        this.selectedText = getSelectedText();
      });
      attachContextMenuListener({
        element: listenElement,
        callback: (e) => {
          if(this.isSelecting ||
            e.target.closest('reaction-element') ||
            (this.verifyTouchLongPress && !this.verifyTouchLongPress())) {
            return;
          }
          this.onTouchLongPress?.(e);
          // * these two lines will fix instant text selection on iOS Safari
          document.body.classList.add('no-select'); // * need no-select on body because chat-input transforms in channels
          listenElement.addEventListener('touchend', (e) => {
            cancelEvent(e); // ! this one will fix propagation to document loader button, etc
            document.body.classList.remove('no-select');
          }, {once: true, capture: true});
          if(IS_MOBILE_SAFARI && IS_STANDALONE) {
            listenElement.addEventListener('mousedown', cancelEvent, {once: true, capture: true});
          }
          cancelSelection();
          cancelEvent(e);
          const element = this.getElementFromTarget(e.target);
          if(element) {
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
  isSameSelectionUnit() {
    return false;
  }

  getElementsBetween(first, last) {
    if(first === last) {
      return [];
    }
    const firstRect = first.getBoundingClientRect();
    const lastRect = last.getBoundingClientRect();
    const difference = (firstRect.top - lastRect.top) || (firstRect.left - lastRect.left);
    const isHigher = difference < 0;
    const parent = findUpClassName(first, this.lookupBetweenParentClassName);
    if(!parent) {
      return [];
    }
    const elements = Array.from(parent.querySelectorAll(this.lookupBetweenElementsQuery));
    let firstIndex = elements.indexOf(first);
    let lastIndex = elements.indexOf(last);
    if(!isHigher) {
      [lastIndex, firstIndex] = [firstIndex, lastIndex];
    }
    return elements.slice(firstIndex + 1, lastIndex);
  }

  isElementShouldBeSelected(element) {
    return this.isMidSelected(element.dataset.peerId.toPeerId(), +element.dataset.mid);
  }

  appendCheckbox(element, checkboxField) {
    element.prepend(checkboxField.label);
  }

  toggleElementCheckbox(element, show) {
    const hasCheckbox = !!this.getCheckboxInputFromElement(element);
    if(show) {
      if(hasCheckbox) {
        return false;
      }
      const checkboxField = new CheckboxField({
        name: element.dataset.mid,
        round: true
      });
      // * if it is a render of new message
      if(this.isSelecting) { // ! avoid breaking animation on start
        if(this.isElementShouldBeSelected(element)) {
          checkboxField.input.checked = true;
          element.classList.add('is-selected');
        }
      }
      this.appendCheckbox(element, checkboxField);
    } else if(hasCheckbox) {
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
    return element.firstElementChild?.tagName === 'LABEL' &&
      element.firstElementChild.firstElementChild;
  }

  async updateContainer(forceSelection = false) {
    const size = this.selectedMids.size;
    if(!size && !forceSelection) {
      return;
    }
    let cantForward = !size;
    let cantDelete = !size;
    const cantSend = !size;
    for(const [peerId, mids] of this.selectedMids) {
      const storageKey = this.getStorageKey(peerId);
      const r = await backend.messages.cantForwardDeleteMids(storageKey, Array.from(mids));
      cantForward ||= r.cantForward;
      cantDelete ||= r.cantDelete;
      if(cantForward && cantDelete) {
        break;
      }
    }
    this.onUpdateContainer?.(cantForward, cantDelete, cantSend);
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
      const p = Array.from(mids).map((mid) => backend.messages.getMessageFromStorage(storageKey, mid));
      selectedMessagesPromises.push(...p);
    });
    return Promise.all(selectedMessagesPromises);
  }

  toggleSelection(toggleCheckboxes = true, forceSelection = false) {
    const wasSelecting = this.isSelecting;
    const size = this.selectedMids.size;
    this.isSelecting = !!size || forceSelection;
    if(wasSelecting === this.isSelecting) {
      return false;
    }
    this.dispatchEvent('toggle', this.isSelecting);
    if(!IS_TOUCH_SUPPORTED) {
      this.listenElement.classList.toggle('no-select', this.isSelecting);
      if(wasSelecting) {
        // ! CANCEL USER SELECTION !
        cancelSelection();
      }
    }
    blurActiveElement();
    const forwards = !!size || forceSelection;
    const toggleResult = this.onToggleSelection?.(forwards, !this.doNotAnimate);
    if(!IS_MOBILE_SAFARI) {
      getAppNavigationController().then((appNavigationController) => {
        if(forwards) {
          appNavigationController.pushItem({
            type: this.navigationType,
            onPop: () => {
              this.cancelSelection();
            }
          });
        } else {
          appNavigationController.removeByType(this.navigationType);
        }
      });
    }
    if(forceSelection) {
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
    return !!set?.has(mid);
  }

  length() {
    return accumulateMapSet(this.selectedMids);
  }

  toggleMid(peerId, mid, unselect) {
    let set = this.selectedMids.get(peerId);
    if(unselect || (unselect === undefined && set?.has(mid))) {
      if(set) {
        set.delete(mid);
        if(!set.size) {
          this.selectedMids.delete(peerId);
        }
      }
    } else {
      if(!set) {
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
    if(!set) {
      return;
    }
    mids.forEach((mid) => {
      set.delete(mid);
    });
    if(!set.size) {
      this.selectedMids.delete(peerId);
    }
    const after = () => {
      this.updateContainer();
      this.toggleSelection();
    };
    if(!batch) {
      after();
    }
    return after;
  }
}
