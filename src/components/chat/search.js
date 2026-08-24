import AppSearch from '@components/appSearch';
import { createSearchGroup } from '@components/searchGroup';
import showDatePickerPopup from '@components/popups/datePicker';
import ripple from '@components/ripple';
import InputSearch from '@components/inputSearch';
import findUpTag from '@helpers/dom/findUpTag';
import cancelEvent from '@helpers/dom/cancelEvent';
import whichChild from '@helpers/dom/whichChild';
import replaceContent from '@helpers/dom/replaceContent';
import { i18n } from '@lib/langPack';
import ListenerSetter from '@helpers/listenerSetter';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import appNavigationController from '@components/appNavigationController';
import { IS_MOBILE_SAFARI } from '@environment/userAgent';
import { DIALOG_LIST_ELEMENT_TAG } from '@lib/appDialogsManager';
import { getMiddleware } from '@helpers/middleware';
import ButtonIcon from '@components/buttonIcon';
export default class ChatSearch {
    constructor(topbar, chat, query) {
        this.topbar = topbar;
        this.chat = chat;
        this.foundCount = 0;
        this.selectedIndex = 0;
        this.onDateClick = (e) => {
            cancelEvent(e);
            showDatePickerPopup({ initDate: new Date(), onPick: this.chat.bubbles.onDatePick });
        };
        this.onResultsClick = (e) => {
            const target = findUpTag(e.target, DIALOG_LIST_ELEMENT_TAG);
            if (target) {
                this.selectResult(target);
            }
        };
        this.onFooterClick = (e) => {
            if (this.foundCount) {
                this.chat.bubbles.container.classList.toggle('search-results-active');
                this.chat.bubbles.updateGoDownVisibility();
                this.results.classList.toggle('active');
            }
        };
        this.onUpClick = (e) => {
            cancelEvent(e);
            this.selectResult(this.searchGroup.list.children[this.selectedIndex + 1]);
        };
        this.onDownClick = (e) => {
            cancelEvent(e);
            this.selectResult(this.searchGroup.list.children[this.selectedIndex - 1]);
        };
        this.middlewareHelper = getMiddleware();
        this.element = document.createElement('div');
        this.element.classList.add('sidebar-header', 'chat-search', 'chatlist-container');
        this.backBtn = ButtonIcon('left sidebar-close-button');
        const listenerSetter = this.listenerSetter = new ListenerSetter();
        const attachClick = (element, callback) => {
            attachClickEvent(element, callback, { listenerSetter });
        };
        attachClick(this.backBtn, () => {
            this.destroy();
        });
        this.inputSearch = new InputSearch({ placeholder: 'Search' });
        // Results
        this.results = document.createElement('div');
        this.results.classList.add('chat-search-results', 'chatlist-container');
        this.searchGroup = createSearchGroup({ type: 'messages', className: '', clickable: false, middleware: this.middlewareHelper.get() });
        attachClick(this.searchGroup.list, this.onResultsClick);
        this.appSearch = new AppSearch(this.results, this.inputSearch, {
            messages: this.searchGroup
        }, this.middlewareHelper.get(), (count) => {
            this.foundCount = count;
            const value = this.inputSearch.value;
            this.foundCountEl.classList.toggle('empty', !value);
            if (!this.foundCount) {
                replaceContent(this.foundCountEl, value ? i18n('NoResult') : '');
                this.results.classList.remove('active');
                this.chat.bubbles.container.classList.remove('search-results-active');
                this.chat.bubbles.updateGoDownVisibility();
                this.upBtn.setAttribute('disabled', 'true');
                this.downBtn.setAttribute('disabled', 'true');
            }
            else {
                this.selectResult(this.searchGroup.list.children[0]);
            }
        });
        this.appSearch.beginSearch(this.chat.peerId, this.chat.threadId);
        // appImManager.topbar.parentElement.insertBefore(this.results, appImManager.bubblesContainer);
        this.chat.bubbles.container.append(this.results);
        // Footer
        this.footer = document.createElement('div');
        this.footer.classList.add('chat-search-footer');
        attachClick(this.footer, this.onFooterClick);
        ripple(this.footer);
        this.foundCountEl = document.createElement('span');
        this.foundCountEl.classList.add('chat-search-count', 'empty');
        this.dateBtn = ButtonIcon('calendar chat-search-calendar', { noRipple: true });
        this.controls = document.createElement('div');
        this.controls.classList.add('chat-search-controls');
        this.upBtn = ButtonIcon('up', { noRipple: true });
        this.downBtn = ButtonIcon('down', { noRipple: true });
        this.upBtn.setAttribute('disabled', 'true');
        this.downBtn.setAttribute('disabled', 'true');
        attachClick(this.dateBtn, this.onDateClick);
        attachClick(this.upBtn, this.onUpClick);
        attachClick(this.downBtn, this.onDownClick);
        this.controls.append(this.upBtn, this.downBtn);
        this.footer.append(this.foundCountEl, this.dateBtn, this.controls);
        this.topbar.container.parentElement.insertBefore(this.footer, chat.input.chatInput);
        // Append container
        this.element.append(this.backBtn, this.inputSearch.container);
        this.topbar.container.classList.add('hide-pinned');
        this.topbar.container.parentElement.append(this.element);
        this.inputSearch.input.focus();
        if (query) {
            this.setQuery(query);
        }
        if (!IS_MOBILE_SAFARI) {
            this.navigationItem = {
                type: 'mobile-search',
                onPop: () => {
                    this.destroy();
                }
            };
            appNavigationController.pushItem(this.navigationItem);
        }
    }
    destroy() {
        this.middlewareHelper.destroy();
        this.topbar.container.classList.remove('hide-pinned');
        this.element.remove();
        this.inputSearch.remove();
        this.results.remove();
        this.footer.remove();
        this.listenerSetter.removeAll();
        this.chat.bubbles.container.classList.remove('search-results-active');
        this.chat.bubbles.updateGoDownVisibility();
        this.chat.search = undefined;
        appNavigationController.removeItem(this.navigationItem);
    }
    setQuery(query) {
        this.inputSearch.inputField.value = query;
    }
    selectResult(elem) {
        if (this.setPeerPromise)
            return this.setPeerPromise;
        const peerId = elem.dataset.peerId.toPeerId();
        const lastMsgId = +elem.dataset.mid || undefined;
        const index = whichChild(elem);
        if (index === (this.foundCount - 1)) {
            this.upBtn.setAttribute('disabled', 'true');
        }
        else {
            this.upBtn.removeAttribute('disabled');
        }
        if (!index) {
            this.downBtn.setAttribute('disabled', 'true');
        }
        else {
            this.downBtn.removeAttribute('disabled');
        }
        this.results.classList.remove('active');
        this.chat.bubbles.container.classList.remove('search-results-active');
        this.chat.bubbles.updateGoDownVisibility();
        const res = this.chat.setPeer({ peerId, lastMsgId });
        this.setPeerPromise = (res instanceof Promise ? res : Promise.resolve(res)).then(() => {
            this.selectedIndex = index;
            replaceContent(this.foundCountEl, i18n('Of', [index + 1, this.foundCount]));
            const renderedCount = this.searchGroup.list.childElementCount;
            if (this.selectedIndex >= (renderedCount - 6)) {
                this.appSearch.searchMore();
            }
        }).finally(() => {
            this.setPeerPromise = null;
        });
    }
}
