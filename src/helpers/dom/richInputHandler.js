import { IS_FIREFOX } from '@environment/userAgent';
import { logger } from '@lib/logger';
import { isCustomFillerNeededBySiblingNode } from '@lib/richTextProcessor/wrapRichText';
import ListenerSetter from '@helpers/listenerSetter';
import { bindActiveWindowListener, getAppWindow } from '@helpers/appWindow';
import BOM from '@helpers/string/bom';
import compareNodes from '@helpers/dom/compareNodes';
import getCaretPosNew from '@helpers/dom/getCaretPosNew';
import placeCaretAtEnd from '@helpers/dom/placeCaretAtEnd';
import whichChild from '@helpers/dom/whichChild';
const NOT_ONLY_BOMS_REG_EXP = new RegExp(`[^${BOM}]`);
export const USING_BOMS = false;
export default class RichInputHandler {
    constructor() {
        this.saveSelectionOnChange = (e) => {
            const element = getAppWindow().document.activeElement; // e.target as HTMLElement;
            this.saveRangeForElement(element);
        };
        this.onFocusOut = (e) => {
            this.lastNode = this.lastOffset = undefined;
        };
        this.onSelectionChange = (e) => {
            var _a;
            const { input } = this;
            if (!input) {
                this.setSelectionClassName(getAppWindow().getSelection());
                return;
            }
            // return;
            // this.log('selectionchange', document.getSelection(), document.getSelection().rangeCount && document.getSelection().getRangeAt(0), getCaretPosN());
            // let {node, offset} = getCaretPos(this.messageInput);
            let caret = this.getCaretPosN();
            do {
                const { node, offset, selection, move } = caret;
                const nodeValue = node === null || node === void 0 ? void 0 : node.nodeValue;
                // if(!nodeValue?.includes(BOM)) {
                if (nodeValue !== BOM || !this.lastNode) {
                    break;
                }
                // node = getFiller(node);
                // const childIndex = whichChild(getFiller(node), true);
                // let toLeft: boolean;
                // // if(node === lastNode) toLeft = lastOffset >= offset;
                // if(node === lastNode) toLeft = lastOffset > offset;
                // else {
                //   // toLeft = whichChild(getFiller(lastNode)) > childIndex;
                //   toLeft = (lastNode.nodeValue === BOM ? whichChild(getFiller(lastNode), true) : whichChild(findUpAsChild(lastNode as any, getFiller(node).parentElement), true)) > childIndex;
                // }
                const toLeft = compareNodes(node, offset, this.lastNode, this.lastOffset) < 0;
                // const childNodes = Array.from(node.parentElement.childNodes);
                // if(toLeft) {
                //   for(let i = childIndex; i >= 0; --i) {
                //     const sibling = childNodes[i];
                //     const {textContent} = sibling;
                //     for()
                //   }
                // }
                // {
                //   if(toLeft === undefined) {
                //     return;
                //   }
                //   const selection = window.getSelection();
                //   selection.modify(selection.isCollapsed ? 'move' : 'extend', toLeft ? 'backward' : 'forward', 'character');
                //   return;
                // }
                // const parent = getFiller(node);
                if (toLeft !== undefined) {
                    // let newNode = toLeft ? parent.previousSibling : parent.nextSibling;
                    if (selection.isCollapsed) {
                        this.superMove(input, caret, toLeft, true);
                        // if(offset === BOM.length) {
                        //   newNode = toLeft ? newNode.nextSibling.nextSibling : parent.previousSibling.previousSibling;
                        // }
                        // setCaretAt(newNode);
                    }
                    else {
                        selection.modify(selection.isCollapsed ? 'move' : 'extend', toLeft ? 'backward' : 'forward', 'character');
                        // const range = selection.getRangeAt(0);
                        // if(toLeft) {
                        //   newNode = parent.previousSibling.previousSibling.firstChild;
                        //   const value = newNode.nodeValue;
                        //   range.setStart(newNode, value?.length);
                        // } else {
                        //   newNode = parent.nextSibling.nextSibling.firstChild;
                        //   range.setEnd(newNode, 0);
                        // }
                    }
                }
                this.log('selectionchange', node, offset, this.lastNode, this.lastOffset, node === this.lastNode, whichChild(this.getFiller(node)), whichChild(this.getFiller(this.lastNode)), toLeft, selection, input.ownerDocument.defaultView.getSelection(), input.ownerDocument.defaultView.getSelection().getRangeAt(0), node === null || node === void 0 ? void 0 : node.parentNode, (_a = this.lastNode) === null || _a === void 0 ? void 0 : _a.parentNode);
                caret = this.getCaretPosN();
                this.lastNode = node;
                this.lastOffset = offset;
                break;
                // if(findPreviousSmthIndex(caret.node) !== smthIndex) {
                //   break;
                // }
            } while (true);
            this.lastNode = this.lastOffset = undefined;
            // if(offset === BOM.length) {
            //   setCaretAt(parent);
            // } else {
            //   setCaretAt(parent.nextSibling);
            // }
            this.setSelectionClassName(caret.selection, input);
        };
        this.onBeforeInput = (e) => {
            var _a;
            const { input, log } = this;
            if (!input) {
                return;
            }
            const addInputCallback = this.addInputCallback.bind(this, input);
            const caretPos = this.getCaretPosN();
            let { node, offset, selection, move } = caretPos;
            log('beforeinput', e, node, offset, selection, caretPos);
            this.lastNode = this.lastOffset = undefined;
            if (e.inputType.startsWith('delete')) { // delete current BOM
                addInputCallback(() => {
                    this.processEmptiedFillers(input);
                    this.removeExtraBOMs(input);
                    this.fixInsertedLineBreaks(input);
                });
                if ((node === null || node === void 0 ? void 0 : node.nodeValue) === BOM && selection.isCollapsed && e.inputType.includes('deleteContent')) {
                    const toLeft = e.inputType.includes('Backward');
                    const moveFirst = (offset === BOM.length && toLeft) || (!offset && !toLeft);
                    this.superMove(input, caretPos, toLeft, moveFirst);
                    // if((offset === BOM.length && toLeft) || (!offset && !toLeft)) {
                    //   move(toLeft);
                    // }
                    // addInputCallback(() => {
                    //   removePossibleBOMSiblingsByNode(getFiller(node));
                    // });
                    // if(node.parentNode.childNodes.length === 1) {
                    //   (node.parentNode as HTMLElement).remove();
                    //   move(e.inputType.includes('Backward') ? false : true);
                    // } else {
                    //   move(e.inputType.includes('Backward') ? true : false);
                    //   addInputCallback(() => {
                    //     move(e.inputType.includes('Backward') ? false : true);
                    //   });
                    // }
                    // for(let i = 0, length = BOM.length + (direction === 'backward' ? offset : BOM.length - offset); i < length; ++i) {
                    //   selection.modify('extend', direction, 'character');
                    // }
                    // selection.modify('extend', direction, 'character');
                    // selection.modify('extend', direction, 'character');
                    // selection.deleteFromDocument();
                    // e.preventDefault();
                }
                else {
                    // const filler = getFiller(node);
                    // if(filler?.classList?.contains('input-filler-text')) {
                    //   const {previousSibling, nextSibling} = filler;
                    //   addInputCallback(() => {
                    //     if(!filler.isConnected) {
                    //       removePossibleBOMSiblings(previousSibling, nextSibling);
                    //     }
                    //     // removeExtraBOMs();
                    //     // processEmptiedFillers();
                    //   });
                    // }
                    // addInputCallback(() => {
                    //   this.fixInsertedLineBreaks(input);
                    // });
                }
            }
            else if (e.inputType.startsWith('insert')) { // clear current BOM
                if ((_a = node === null || node === void 0 ? void 0 : node.classList) === null || _a === void 0 ? void 0 : _a.contains('input-something') /*  || (node.textContent === BOM && offset === BOM.length) */) {
                    node = node.previousSibling.firstChild;
                    const range = selection.getRangeAt(0);
                    range.setStart(node, 0);
                    range.setEnd(node, 0);
                    range.collapse(true);
                    // selection.modify('move', 'backward', 'character');
                    const c = this.getCaretPosN();
                    node = c.node;
                    selection = c.selection;
                    offset = c.offset;
                }
                if (node && node.textContent === BOM && offset === BOM.length) {
                    // const range = selection.getRangeAt(0);
                    // range.setStart(node, 0);
                    // range.setEnd(node, 0);
                    // range.collapse(true);
                    selection.modify('move', 'backward', 'character');
                    const c = this.getCaretPosN();
                    node = c.node;
                    selection = c.selection;
                    offset = c.offset;
                }
                // if(node && node.textContent === BOM && offset === 0) {
                //   selection.modify('move', 'forward', 'character');
                //   offset = BOM.length;
                // }
                if (e.inputType === 'insertLineBreak' || true) {
                    // const appendix = 'X';
                    // const textNode = document.createTextNode(appendix);
                    // if(node.parentElement !== this.messageInput) node.parentElement.after(textNode);
                    // else node.after(textNode);
                    // selection.modify('move', 'forward', 'character');
                    // selection.modify('move', 'forward', 'character');
                    // addInputCallback(() => {
                    //   textNode.remove();
                    // });
                    /* if(node?.nodeValue === BOM) */ {
                        // const parent = node.parentElement;
                        // parent.contentEditable = 'false';
                        // addInputCallback(() => {
                        //   parent.contentEditable = 'inherit';
                        // });
                        // node.parentElement.remove();
                        // const textNode = document.createTextNode(appendix);
                        // if(node.parentElement !== this.messageInput) node.parentElement.after(textNode);
                        // else node.after(textNode);
                        // // selection.modify('move', 'forward', 'character');
                        // // selection.modify('move', 'forward', 'character');
                        // addInputCallback(() => {
                        //   textNode.remove();
                        // });
                        // fix case when focused somehow on span instead of text node
                        if (node && node.nodeType === node.ELEMENT_NODE) {
                            node = node.firstChild;
                            log.warn('fixing focus on span');
                        }
                        const isBOM = (node === null || node === void 0 ? void 0 : node.nodeValue) === BOM;
                        log('inserting line break', isBOM, node, `"${node === null || node === void 0 ? void 0 : node.nodeValue}"`, (node === null || node === void 0 ? void 0 : node.parentElement) ? Array.from(node.parentElement.childNodes).slice() : []);
                        if (isBOM) {
                            // (node as ChildNode).replaceWith(this.messageInput.querySelector('.lol'));
                            const parentElement = node.parentElement;
                            parentElement.classList.replace('input-filler', 'input-filler-text');
                            const childNodesLength = parentElement.childNodes.length;
                            addInputCallback(() => {
                                const newChildNodesLength = parentElement.childNodes.length;
                                if (newChildNodesLength > 1 /*  && newChildNodesLength !== childNodesLength */) {
                                    log('inserting line break, remove');
                                    node = Array.from(parentElement.childNodes).find((node) => node.nodeValue === BOM);
                                    parentElement.t = node;
                                    // node?.remove();
                                    // const n = parentElement.firstChild;
                                    // const range = selection.getRangeAt(0);
                                    // range.setStart(n, n.nodeValue.length);
                                    // range.setEnd(n, n.nodeValue.length);
                                }
                                else if (node.nodeValue !== BOM) {
                                    log('inserting line break, deleteData');
                                    node.deleteData(node.nodeValue.indexOf(BOM), BOM.length);
                                    // node = document.createTextNode(BOM);
                                }
                                this.fixInsertedLineBreaks(input);
                                // (parentElement as any).t = node;
                                // node.remove();
                            });
                            // addInputCallback(() => {
                            //   node.parentElement.classList.replace('input-filler', 'input-filler3');
                            //   const s = document.createElement('span');
                            //   s.style.display = 'none';
                            //   node.replaceWith(s);
                            //   s.prepend(node);
                            // });
                        }
                        else if (e.inputType === 'insertLineBreak') {
                            addInputCallback(() => {
                                this.fixInsertedLineBreaks(input);
                            });
                            // const range = selection.getRangeAt(0);
                            // this.messageInput.querySelectorAll<HTMLElement>('.input-something').forEach((el) => {
                            //   el.contentEditable = 'inherit';
                            // });
                            // addInputCallback(() => {
                            //   this.messageInput.querySelectorAll<HTMLElement>('.input-something').forEach((el) => {
                            //     el.contentEditable = 'false';
                            //   });
                            //   selection.removeAllRanges();
                            //   selection.addRange(range);
                            // }, false);
                        } /*  else if(node &&
                          node.nodeType === node.TEXT_NODE &&
                          node.nodeValue.length === offset) {
              
                        } */
                        // if(e.inputType === 'insertLineBreak') {
                        //   e.preventDefault();
                        //   document.execCommand('insertHTML', false, '<span class="lol">\n</span>');
                        //   this.messageInputField.simulateInputEvent();
                        // }
                        // node.parentElement.replaceWith(node);
                        // selection.removeAllRanges();
                        // const range = new Range();
                        // range.setStart(node, 0);
                        // range.setEnd(node, node.nodeValue.length);
                        // selection.addRange(range);
                        // node.parentElement.classList.remove('input-filler');
                        // node.parentElement
                    }
                    // document.execCommand('insertHTML', false, '\n');
                    // e.preventDefault();
                    // (node as CharacterData).deleteData(node.nodeValue.indexOf(BOM), BOM.length);
                    // if(node?.nodeValue === BOM) {
                    //   addInputCallback(() => {
                    //     node.remove();
                    //   });
                    // }
                    // this.messageInputField.simulateInputEvent();
                    // this.messageInput.querySelectorAll<HTMLElement>('.input-something').forEach((el) => {
                    //   el.contentEditable = 'inherit';
                    // });
                    // addInputCallback(() => {
                    //   this.messageInput.querySelectorAll<HTMLElement>('.input-something').forEach((el) => {
                    //     el.contentEditable = 'false';
                    //   });
                    // });
                    return;
                }
                if ((node === null || node === void 0 ? void 0 : node.nodeValue) === BOM) {
                    // node.nodeValue = ''; // ! will move cursor forward
                    // addInputCallback(() => {
                    //   (node as CharacterData).deleteData(node.nodeValue.indexOf(BOM), BOM.length);
                    // });
                    if (e.inputType === 'insertLineBreak') {
                        if (offset === BOM.length) {
                            selection.modify('move', 'backward', 'character');
                        }
                        // if(offset !== BOM.length) {
                        //   selection.modify('move', 'forward', 'character');
                        // }
                        addInputCallback(() => {
                            node.remove();
                            // (node as CharacterData).deleteData(node.nodeValue.indexOf(BOM), BOM.length);
                            // selection.modify('move', 'forward', 'character');
                            setTimeout(() => {
                                selection.modify('move', 'forward', 'character');
                            }, 0);
                        });
                    }
                    // node.parentElement.replaceWith(node);
                    // node.parentElement.replaceWith(node);
                    if (e.inputType === 'insertLineBreak') {
                        // const previousParentSibling = node.parentNode.previousSibling;
                        // addInputCallback(() => {
                        //   if(previousParentSibling.nextSibling.nodeValue === '\n') {
                        //     previousParentSibling.nextSibling.remove();
                        //     setTimeout(() => {
                        //       // selection.modify('move', 'forward', 'character');
                        //       // selection.modify('move', 'forward', 'character');
                        //     }, 0);
                        //   } else {
                        //     previousParentSibling.nextSibling.nodeValue = previousParentSibling.nextSibling.nodeValue.replace('\n\n', '\n');
                        //   }
                        // });
                    }
                    else {
                        // if(node.parentElement !== this.messageInput) {
                        //   node.parentElement.replaceWith(node);
                        // }
                        // setTimeout(() => {
                        //   this.log(JSON.stringify(node.parentElement.innerHTML));
                        //   node.nodeValue = node.nodeValue.replace(BOM, '');
                        //   // (node as CharacterData).deleteData(node.nodeValue.indexOf(BOM), BOM.length);
                        //   this.log(JSON.stringify(node.parentElement.innerHTML));
                        // }, 1000);
                        addInputCallback(() => {
                            node.deleteData(node.nodeValue.indexOf(BOM), BOM.length);
                            if (!node.nodeValue) {
                                node.remove();
                            }
                            // selection.modify('move', 'forward', 'character');
                        });
                    }
                    if (selection.isCollapsed && false) {
                        node.parentElement.replaceWith(node);
                        // const textNode = document.createTextNode(BOM);
                        // (node.parentNode as any as ChildNode).after(textNode);
                        // setCaretAt(textNode.nextSibling);
                        // selection.modify('move', 'forward', 'character');
                        node.remove();
                        // (node as CharacterData).deleteData(node.nodeValue.indexOf(BOM), BOM.length);
                        // selection.modify('move', 'forward', 'character');
                        // selection.collapseToEnd();
                        // addInputCallback(() => {
                        //   (textNode as CharacterData).deleteData(textNode.nodeValue.indexOf(BOM), BOM.length);
                        //   node.parentElement.remove();
                        // });
                    }
                }
                else if (e.inputType === 'insertLineBreak' &&
                    node &&
                    node.nodeType === node.TEXT_NODE &&
                    node.nodeValue.length === offset) {
                    log('inserting line break');
                    // const appendix = '\x01';
                    input.querySelectorAll('.input-something').forEach((el) => {
                        el.contentEditable = 'inherit';
                    });
                    addInputCallback(() => {
                        input.querySelectorAll('.input-something').forEach((el) => {
                            el.contentEditable = 'false';
                        });
                    });
                    // const textNode = document.createTextNode(appendix);
                    // if(node.parentElement !== this.messageInput) node.parentElement.after(textNode);
                    // else node.after(textNode);
                    // // selection.modify('move', 'forward', 'character');
                    // addInputCallback(() => {
                    //   textNode.remove();
                    // });
                    // const offset = node.nodeValue.length;
                    // (node as CharacterData).insertData(offset, appendix);
                    // addInputCallback(() => {
                    //   selection.modify('move', 'forward', 'character');
                    //   (node as CharacterData).deleteData(node.nodeValue.indexOf(appendix), appendix.length);
                    //   if(!node.nodeValue) {
                    //     node.remove();
                    //   }
                    // });
                }
            }
            else if (e.inputType === 'historyUndo') { // have to remove extra BOMs
                addInputCallback(() => {
                    this.processFilledFillers(input);
                    this.processEmptiedFillers(input);
                    this.removeExtraBOMs(input);
                    this.removeEmptyTextNodes(input);
                    // ! lol what, caret will be at the wrong position, have to set it to the same
                    this.fixBuggedCaret();
                    // lol
                    // this.messageInput.querySelectorAll('.has-text').forEach((el) => {
                    //   if(el.textContent === BOM) {
                    //     el.firstElementChild.replaceWith(el.firstElementChild.firstChild);
                    //     el.classList.replace('input-filler3', 'input-filler');
                    //   }
                    // });
                });
            }
            else if (e.inputType === 'historyRedo') {
                // if(node?.nodeValue === BOM && offset === BOM.length) {
                //   selection.modify('move', 'backward', 'character');
                // }
                addInputCallback(() => {
                    this.processFilledFillers(input);
                    this.processEmptiedFillers(input);
                    // fix contenteditable attribute
                    input.querySelectorAll('.input-something:not([contenteditable])').forEach((el) => {
                        el.contentEditable = 'false';
                    });
                    this.removeExtraBOMs(input);
                    // ! lol what, caret will be at the wrong position, have to set it to the same
                    this.fixBuggedCaret();
                });
            }
        };
        this.onKeyDown = (e) => {
            var _a;
            const key = e.key;
            // // have to ignore line up and down
            if (key === 'ArrowDown' || key === 'ArrowUp') {
                this.lastNode = this.lastOffset = undefined;
            }
            else {
                const { node, offset } = this.getCaretPosN();
                this.lastNode = node /* getFiller(node) */, this.lastOffset = offset;
                if (this.lastNode === this.input) {
                    this.lastNode = this.lastOffset = undefined;
                }
            }
            this.log('keydown', this.lastNode, (_a = this.lastNode) === null || _a === void 0 ? void 0 : _a.parentNode, this.lastOffset, this.getCaretPosN(), e);
        };
        this.log = logger('RICH-INPUT');
        this.listenerSetter = new ListenerSetter();
        this.savedRanges = new WeakMap();
        // These are document-level (`selectionchange`/`keydown`/`beforeinput`/…) — they must follow the
        // active window, else while the client is popped into a Document PiP window they fire on the PiP
        // document and the chat-input rich-text handling (markdown shortcuts, BOM caret fixes) goes dead.
        // This singleton lives for the app's lifetime, so the follow-subscriptions are never disposed.
        bindActiveWindowListener((w) => w.document, 'selectionchange', this.saveSelectionOnChange);
        if (USING_BOMS) {
            bindActiveWindowListener((w) => w.document, 'focusout', this.onFocusOut);
            bindActiveWindowListener((w) => w.document, 'selectionchange', this.onSelectionChange);
            bindActiveWindowListener((w) => w.document, 'beforeinput', this.onBeforeInput);
            bindActiveWindowListener((w) => w.document, 'keydown', this.onKeyDown, { capture: true });
            if (IS_FIREFOX) {
                this.inputCaptureCallbacks = [];
                bindActiveWindowListener((w) => w.document, 'input', () => {
                    this.inputCaptureCallbacks.forEach((callback) => callback());
                    this.inputCaptureCallbacks.length = 0;
                }, { capture: true });
            }
        }
    }
    get input() {
        const selection = getAppWindow().getSelection();
        const { anchorNode: node } = selection;
        if (!node)
            return;
        return (node.closest ? node : node.parentElement).closest('[contenteditable="true"]');
    }
    saveRangeForElement(element) {
        if (element && (element.isContentEditable || element.tagName === 'INPUT')) {
            const selection = element.ownerDocument.defaultView.getSelection();
            if (selection.rangeCount) {
                this.savedRanges.set(element, selection.getRangeAt(0));
            }
        }
    }
    findPreviousSmthIndex(input, node, something) {
        // node = this.getFiller(node);
        // const childNodes = Array.from(node.parentElement.childNodes);
        // fillerIndex = childNodes.indexOf(node);
        // let smthIndex = -1;
        // for(let i = fillerIndex; i >= 0; --i) {
        //   const node = childNodes[i];
        //   if((node as HTMLElement)?.classList?.contains('input-something')) {
        //     smthIndex = i;
        //     break;
        //   }
        // }
        // return smthIndex;
        const elements = Array.from(something !== null && something !== void 0 ? something : input.querySelectorAll('.input-something'));
        const index = elements.findIndex((element) => compareNodes(element, 0, node, 0) >= 0);
        return index === -1 ? elements.length - 1 : Math.max(0, index - 1);
    }
    superMove(input, caret, toLeft, fromSelectionChange) {
        var _a, _b;
        const { node, offset, move } = caret;
        const something = input.querySelectorAll('.input-something');
        const smthIndex = this.findPreviousSmthIndex(input, node, something);
        const r = input.ownerDocument.createRange();
        r[toLeft ? 'setEnd' : 'setStart'](node, offset);
        if (fromSelectionChange) {
            move(toLeft);
        }
        const c = this.getCaretPosN();
        if (((_a = c.node) === null || _a === void 0 ? void 0 : _a.nodeValue) === BOM && (!fromSelectionChange || node === this.lastNode)) {
            const idx = this.findPreviousSmthIndex(input, c.node, something);
            let moved = !fromSelectionChange;
            do {
                const c = this.getCaretPosN();
                const idxidx = this.findPreviousSmthIndex(input, c.node, something);
                r[toLeft ? 'setStart' : 'setEnd'](c.node, c.offset);
                const rangeString = r.toString();
                const onlyBOMs = !NOT_ONLY_BOMS_REG_EXP.test(rangeString);
                this.log('test cursor', rangeString, onlyBOMs, idx, idxidx);
                if (onlyBOMs &&
                    ((_b = c.node) === null || _b === void 0 ? void 0 : _b.nodeValue) === BOM &&
                    idxidx === idx &&
                    // (idxidx > 1 || c.offset) &&
                    // (idxidx < (getFiller(c.node).parentElement.childNodes.length - 2) || c.offset < BOM.length)
                    (idxidx || c.offset) &&
                    (idxidx < (something.length - 1) || c.offset < BOM.length)) {
                    move(toLeft);
                    moved = true;
                }
                else if (!moved) {
                    break;
                }
                else {
                    if ((!this.getFiller(node).classList.contains('input-filler-text') && idx !== smthIndex) || c.offset === BOM.length) {
                        move(!toLeft);
                    }
                    break;
                }
            } while (true);
        }
    }
    restoreSavedRange(input) {
        const range = this.getSavedRange(input);
        if (!range) {
            return false;
        }
        const selection = input.ownerDocument.defaultView.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        return true;
    }
    getSavedRange(input) {
        return this.savedRanges.get(input);
    }
    makeFocused(input) {
        if (input.ownerDocument.activeElement !== input && !this.restoreSavedRange(input)) {
            placeCaretAtEnd(input, false, false);
        }
    }
    fixInsertedLineBreaks(input) {
        input.querySelectorAll('br').forEach((br) => {
            br.classList.add('br-not-br');
        });
    }
    fixBuggedCaret() {
        const selection = getAppWindow().getSelection();
        const range = selection.getRangeAt(0);
        selection.removeAllRanges();
        selection.addRange(range);
    }
    addInputCallback(input, callback, capture = true) {
        const newCallback = () => {
            this.log('input modify callback');
            callback();
        };
        if (capture && IS_FIREFOX)
            this.inputCaptureCallbacks.push(newCallback);
        else
            this.listenerSetter.add(input)('input', newCallback, { once: true, capture });
    }
    removeExtraBOMs(input) {
        const c = (sibling) => {
            var _a;
            return (_a = sibling === null || sibling === void 0 ? void 0 : sibling.classList) === null || _a === void 0 ? void 0 : _a.contains('input-something');
        };
        input.querySelectorAll('.input-filler').forEach((el) => {
            var _a;
            const { previousSibling, nextSibling } = el;
            let needed = false;
            // if(!(previousSibling as HTMLElement)?.classList?.contains('input-filler') && isCustomFillerNeededBySiblingNode(previousSibling)) {
            if (!((_a = nextSibling === null || nextSibling === void 0 ? void 0 : nextSibling.classList) === null || _a === void 0 ? void 0 : _a.contains('input-filler')) && isCustomFillerNeededBySiblingNode(nextSibling)) {
                needed = c(previousSibling) || c(nextSibling);
            }
            if (!needed) {
                this.log.warn('removing empty bom node', el);
                el.remove();
            }
        });
    }
    getFiller(node) {
        return node && node.nodeType === node.TEXT_NODE && node.parentElement !== this.input ? node.parentElement : node;
    }
    getCaretPosN() {
        const ret = getCaretPosNew(this.input);
        // const {node} = ret;
        // if((node as HTMLElement)?.classList?.contains('input-something')) {
        //   ret.node = node.previousSibling;
        //   ret.offset = ret.node.textContent.length;
        // }
        return Object.assign(Object.assign({}, ret), { move: this.move.bind(this, ret.selection) });
    }
    removeEmptyTextNodes(input) {
        const { log } = this;
        // let i = -1;
        // remove empty text nodes
        const treeWalker = document.createTreeWalker(input, NodeFilter.SHOW_TEXT, { acceptNode: (node) => node.parentElement === input && !node.nodeValue /*  && !++i */ ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
        let textNode;
        while (textNode = treeWalker.nextNode()) {
            log.warn('removing empty text node', textNode);
            textNode.remove();
        }
    }
    removePossibleBOMSiblings(previousSibling, nextSibling) {
        [previousSibling, nextSibling].forEach((sibling) => {
            var _a;
            if ((_a = sibling === null || sibling === void 0 ? void 0 : sibling.classList) === null || _a === void 0 ? void 0 : _a.contains('input-filler')) {
                sibling.remove();
            }
        });
    }
    removePossibleBOMSiblingsByNode(node) {
        const { previousSibling, nextSibling } = node;
        this.removePossibleBOMSiblings(previousSibling, nextSibling);
    }
    ;
    processEmptiedFillers(input) {
        input.querySelectorAll('.input-filler-text').forEach((el) => {
            var _a;
            this.removeExtraBOMs(el);
            let cleanSiblings = true;
            if (!el.textContent) {
                el.classList.replace('input-filler-text', 'input-filler');
                const textNode = Array.from(el.childNodes).find((node) => node.nodeType === node.TEXT_NODE);
                if (textNode) {
                    textNode.insertData(0, BOM);
                }
                else if ((_a = el.t) === null || _a === void 0 ? void 0 : _a.nodeValue) {
                    el.append(el.t);
                }
                else {
                    el.append(document.createTextNode(BOM));
                }
            }
            else if (!NOT_ONLY_BOMS_REG_EXP.test(el.textContent) && !el.querySelector('.input-something')) {
                el.classList.replace('input-filler-text', 'input-filler');
            }
            else {
                cleanSiblings = false;
            }
            if (cleanSiblings) {
                this.removePossibleBOMSiblingsByNode(el);
            }
        });
    }
    processFilledFillers(input) {
        // remove the BOM when changing to text
        input.querySelectorAll('.input-filler').forEach((el) => {
            if (el.textContent !== BOM) {
                el.classList.replace('input-filler', 'input-filler-text');
                const t = el.t;
                const bomNode = Array.from(el.childNodes).find((node) => node.nodeType === node.TEXT_NODE && node.nodeValue.includes(BOM));
                if (bomNode && !(t === null || t === void 0 ? void 0 : t.nodeValue)) {
                    const idx = bomNode.nodeValue.indexOf(BOM);
                    if (idx !== -1) {
                        bomNode.deleteData(idx, BOM.length);
                    }
                }
                // t?.remove();
            }
        });
    }
    setSelectionClassName(selection, input) {
        // Array.from(this.messageInput.querySelectorAll('.selection')).forEach((element) => {
        //   element.classList.remove('selection');
        // });
        if (selection.rangeCount) {
            const range = selection.getRangeAt(0);
            if (input) {
                Array.from(input.querySelectorAll('.input-selectable')).forEach((element) => {
                    element.classList.toggle('selection', !range.collapsed && range.intersectsNode(element));
                });
            }
            else {
                Array.from(document.querySelectorAll('.input-selectable.selection')).forEach((element) => element.classList.remove('selection'));
            }
        }
    }
    move(selection, left) {
        const { focusNode: focusNodeBefore, focusOffset: focusOffsetBefore } = selection;
        selection.modify('extend', left ? 'backward' : 'forward', 'character');
        // if(offset === nodeValue.length) {
        //   selection.modify('extend', !left ? 'backward' : 'forward', 'character');
        // }
        if (left)
            selection.collapseToStart();
        else
            selection.collapseToEnd();
        const { focusNode: focusNodeAfter, focusOffset: focusOffsetAfter } = selection;
        this.log('moving cursor', left, focusNodeBefore, focusNodeBefore.nodeType === focusNodeBefore.ELEMENT_NODE ? focusNodeBefore : focusNodeBefore.parentElement, focusOffsetBefore, focusNodeAfter, focusNodeAfter.nodeType === focusNodeAfter.ELEMENT_NODE ? focusNodeAfter : focusNodeAfter.parentElement, focusOffsetAfter);
    }
    prepareApplyingMarkdown() {
        const { input } = this;
        // do not wrap fillers into spans
        const fillers = input.querySelectorAll('.input-filler');
        // fillers.forEach((el) => {
        //   el.contentEditable = 'false';
        // });
        const smths = input.querySelectorAll('.input-something');
        smths.forEach((el) => {
            el.contentEditable = 'inherit';
        });
        return () => {
            fillers.forEach((el) => {
                el.contentEditable = 'inherit';
            });
            smths.forEach((el) => {
                el.contentEditable = 'false';
            });
            this.removeExtraBOMs(input);
        };
    }
    static getInstance() {
        var _a;
        return (_a = this.INSTANCE) !== null && _a !== void 0 ? _a : (this.INSTANCE = new RichInputHandler());
    }
}
