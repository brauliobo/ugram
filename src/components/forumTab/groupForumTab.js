var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import appDialogsManager from '@lib/appDialogsManager';
import appImManager from '@lib/appImManager';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import { AutonomousForumTopicList } from '@components/autonomousDialogList/forumTopics';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import { ChatType } from '@components/chat/chatType';
import PopupElement from '@components/popups';
import PopupDeleteDialog from '@components/popups/deleteDialog';
import appSidebarLeft from '@components/sidebarLeft';
import { AppEditTopicTab } from '@components/solidJsTabs/tabs';
import AppSharedMediaTab from '@components/sidebarRight/tabs/sharedMediaTab';
import SortedDialogList from '@components/sortedDialogList';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import { ForumTab } from '@components/forumTab/forumTab';
import InputSearch from '@components/inputSearch';
export class GroupForumTab extends ForumTab {
    constructor() {
        super(...arguments);
        this.viewAsMessages = () => __awaiter(this, void 0, void 0, function* () {
            const chat = appImManager.chat;
            const peerId = this.peerId;
            this._close();
            yield this.managers.appChatsManager.toggleViewForumAsMessages(peerId.toChatId(), true);
            appImManager[(chat === null || chat === void 0 ? void 0 : chat.peerId) === peerId ? 'setPeer' : 'setInnerPeer'](this.getOptionsForMessages());
        });
    }
    syncInit() {
        super.syncInit();
        this.container.classList.add('topic-dialogs-override');
        this.xd = new AutonomousForumTopicList({ peerId: this.peerId, appDialogsManager });
        this.xd.scrollable = this.scrollable;
        this.xd.sortedList = new SortedDialogList({
            itemSize: 64,
            noAvatar: true,
            appDialogsManager,
            scrollable: this.scrollable,
            managers: this.managers,
            log: this.log,
            requestItemForIdx: this.xd.requestItemForIdx,
            onListShrinked: this.xd.onListShrinked,
            indexKey: 'index_0',
            virtualFilterId: this.peerId
        });
        const list = this.xd.sortedList.list;
        appDialogsManager.setListClickListener({ list, onFound: null, withContext: true });
        this.scrollable.append(list);
        this.xd.bindScrollable();
        this.searchButton.remove();
        this.topicSearch = new InputSearch({
            placeholder: 'Search',
            onChange: (query) => this.xd.setQuery(query),
            debounceTime: 200,
            noBorder: true,
            noFocusEffect: true,
            noPlaceholderAnimation: true
        });
        this.topicSearch.container.classList.add('forum-topic-search');
        this.header.after(this.topicSearch.container);
        this.middlewareHelper.get().onDestroy(() => this.topicSearch.remove());
        const btnMenu = ButtonMenuToggle({
            listenerSetter: this.listenerSetter,
            direction: 'bottom-left',
            buttons: [{
                    icon: 'add',
                    text: 'ForumTopic.Context.New',
                    onClick: () => {
                        appSidebarLeft.createTab(AppEditTopicTab).open({ peerId: this.peerId });
                    },
                    separatorDown: true,
                    verify: () => this.managers.appChatsManager.hasRights(this.peerId.toChatId(), 'manage_topics')
                }, {
                    icon: 'info',
                    text: 'ForumTopic.Context.Info',
                    onClick: () => {
                        AppSharedMediaTab.open(appSidebarLeft, this.peerId);
                    }
                }, {
                    icon: 'message',
                    text: 'ForumTopic.Context.ShowAsMessages',
                    onClick: this.viewAsMessages,
                    verify: () => {
                        const chat = appImManager.chat;
                        return !chat || !appImManager.isSamePeer(chat, this.getOptionsForMessages());
                    }
                }, {
                    icon: 'adduser',
                    text: 'ForumTopic.Context.AddMember',
                    onClick: () => { },
                    verify: () => false && this.managers.appChatsManager.hasRights(this.peerId.toChatId(), 'invite_users')
                }, {
                    icon: 'logout',
                    danger: true,
                    text: 'LeaveMegaMenu',
                    onClick: () => {
                        PopupElement.createPopup(PopupDeleteDialog, this.peerId, undefined, (promise) => {
                            this._close();
                        });
                    },
                    separator: true,
                    verify: () => __awaiter(this, void 0, void 0, function* () { return !!(yield this.managers.appMessagesManager.getDialogOnly(this.peerId)); })
                }]
        });
        this.listenerSetter.add(rootScope)('history_reload', (peerId) => {
            if (this.peerId !== peerId) {
                return;
            }
            this.xd.fullReset();
        });
        this.listenerSetter.add(rootScope)('chat_update', (chatId) => {
            if (this.peerId !== chatId.toPeerId(true)) {
                return;
            }
            const chat = apiManagerProxy.getChat(chatId);
            if (!chat.pFlags.forum) {
                appDialogsManager.toggleForumTab(undefined, this);
            }
        });
        this.header.append(btnMenu);
    }
    asyncInit() {
        const _super = Object.create(null, {
            asyncInit: { get: () => super.asyncInit }
        });
        return __awaiter(this, void 0, void 0, function* () {
            yield _super.asyncInit.call(this);
            const middleware = this.middlewareHelper.get();
            const peerId = this.peerId;
            this.managers.apiUpdatesManager.subscribeToChannelUpdates(this.peerId.toChatId());
            middleware.onDestroy(() => {
                this.managers.apiUpdatesManager.unsubscribeFromChannelUpdates(this.peerId.toChatId());
            });
            const peerTitlePromise = wrapPeerTitle({
                peerId,
                dialog: true,
                wrapOptions: { middleware }
            });
            const setStatusPromise = appImManager.setPeerStatus({
                peerId,
                element: this.subtitle,
                needClear: true,
                useWhitespace: false,
                middleware,
                noTyping: true
            });
            return Promise.all([
                peerTitlePromise,
                setStatusPromise
            ]).then(([peerTitle, setStatus
            // _
            ]) => {
                if (!middleware()) {
                    return;
                }
                this.title.append(peerTitle);
                setStatus === null || setStatus === void 0 ? void 0 : setStatus();
            });
        });
    }
    getOptionsForMessages() {
        return {
            peerId: this.peerId,
            type: ChatType.Chat
        };
    }
}
