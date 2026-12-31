import appDialogsManager from '@lib/appDialogsManager';
import Scrollable from '@components/scrollable';
import replaceContent from '@helpers/dom/replaceContent';
import { i18n } from '@lib/langPack';
import rootScope from '@lib/rootScope';
import apiManagerProxy from '@lib/apiManagerProxy';
import backend from '@backend';
import {SearchFilterKind} from '@backend/model';
export default class AppSearch {
    constructor(container, searchInput, searchGroups, middleware, onSearch, noIcons, fromSavedDialog) {
        this.container = container;
        this.searchInput = searchInput;
        this.searchGroups = searchGroups;
        this.onSearch = onSearch;
        this.noIcons = noIcons;
        this.fromSavedDialog = fromSavedDialog;
        this.minMsgId = 0;
        this.loadedCount = -1;
        this.foundCount = -1;
        this.searchPromise = null;
        this.searchTimeout = 0;
        this.query = '';
        this.listsContainer = null;
        this.threadId = 0;
        this.middlewareHelper = middleware.create();
        this.scrollable = new Scrollable(this.container);
        this.listsContainer = this.scrollable.container;
        for (const i in this.searchGroups) {
            this.listsContainer.append(this.searchGroups[i].container);
        }
        if (this.searchGroups.messages) {
            this.scrollable.setVirtualContainer(this.searchGroups.messages.list);
        }
        this.searchInput.onChange = (value) => {
            /* if(!value.trim()) {
              //this.peerId = 0;
              return;
            } */
            this.query = value;
            this.reset(false);
            this.searchMore();
        };
        this.scrollable.onScrolledBottom = () => {
            if (!this.query.trim())
                return;
            if (!this.searchTimeout) {
                this.searchTimeout = window.setTimeout(() => {
                    this.searchMore();
                    this.searchTimeout = 0;
                }, 0);
            }
        };
    }
    reset(all = true) {
        if (all) {
            this.searchInput.value = '';
            this.query = '';
            this.peerId = undefined;
            this.threadId = 0;
        }
        this.middlewareHelper.clean();
        this.minMsgId = 0;
        this.loadedCount = -1;
        this.foundCount = -1;
        for (const i in this.searchGroups) {
            this.searchGroups[i].clear();
        }
        this.searchPromise = null;
    }
    beginSearch(peerId, threadId = 0, query = '') {
        this.peerId = peerId;
        this.threadId = threadId;
        if (this.query !== query) {
            this.searchInput.inputField.value = query;
        }
        this.searchInput.input.focus();
    }
    searchMore() {
        var _a;
        if (this.searchPromise)
            return this.searchPromise;
        const query = this.query;
        if (!query.trim()) {
            (_a = this.onSearch) === null || _a === void 0 ? void 0 : _a.call(this, 0);
            return;
        }
        if (this.foundCount !== -1 && this.loadedCount >= this.foundCount) {
            return Promise.resolve();
        }
        const offsetId = this.minMsgId || 0;
        const middleware = this.middlewareHelper.get();
        return this.searchPromise = backend.messages.getHistory({
            peerId: this.peerId,
            query,
            inputFilter: backend.model.input.searchFilter(SearchFilterKind.EMPTY),
            offsetId,
            limit: 20,
            threadId: this.threadId
        }).then((res) => {
            var _a;
            if (!middleware()) {
                return;
            }
            this.searchPromise = null;
            if (this.searchInput.value !== query) {
                return;
            }
            // console.log('input search result:', this.peerId, query, null, maxId, 20, res);
            let { count, messages, history } = res;
            if (!messages) {
                messages = history.map((mid) => apiManagerProxy.getMessageByPeer(this.peerId, mid));
            }
            // * a mid can have no message behind it (deleted, or a synthetic bound), skip such holes
            messages = res.messages = messages.filter(Boolean);
            if (messages.length && messages[0].mid === this.minMsgId) {
                messages.shift();
            }
            const searchGroup = this.searchGroups.messages;
            messages.forEach((message) => {
                try {
                    const peerId = this.peerId ? message.fromId : message.peerId;
                    appDialogsManager.addDialogAndSetLastMessage({
                        peerId: this.fromSavedDialog ? rootScope.myId : peerId,
                        container: this.scrollable /* searchGroup.list */,
                        avatarSize: 'bigger',
                        meAsSaved: false,
                        message,
                        query,
                        noIcons: this.noIcons,
                        wrapOptions: {
                            middleware
                        },
                        threadId: this.fromSavedDialog ? (message.saved_peer_id ? backend.model.peer.peerId(message.saved_peer_id) : rootScope.myId) : undefined
                    });
                }
                catch (err) {
                    console.error('[appSearch] render search result', err);
                }
            });
            searchGroup.toggle();
            this.minMsgId = messages.length && messages[messages.length - 1].mid;
            if (this.loadedCount === -1) {
                this.loadedCount = 0;
            }
            this.loadedCount += messages.length;
            if (this.foundCount === -1) {
                this.foundCount = count;
                if (searchGroup.nameEl) {
                    replaceContent(searchGroup.nameEl, i18n(count ? 'Chat.Search.MessagesFound' : 'Chat.Search.NoMessagesFound', [count]));
                }
                (_a = this.onSearch) === null || _a === void 0 ? void 0 : _a.call(this, this.foundCount);
            }
        }).catch((err) => {
            if (!middleware()) {
                return;
            }
            console.error('search error', err);
            this.searchPromise = null;
        });
    }
}
