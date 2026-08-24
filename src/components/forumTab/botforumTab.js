var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import middlewarePromise from '@helpers/middlewarePromise';
import namedPromises from '@helpers/namedPromises';
import asyncThrottle from '@helpers/schedulers/asyncThrottle';
import appDialogsManager from '@lib/appDialogsManager';
import { isDialog } from '@appManagers/utils/dialogs/isDialog';
import { i18n } from '@lib/langPack';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import { AutonomousBotforumTopicList } from '@components/autonomousDialogList/botforumTopics';
import SortedDialogList from '@components/sortedDialogList';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import { ForumTab } from '@components/forumTab/forumTab';
export class BotforumTab extends ForumTab {
    constructor() {
        super(...arguments);
        this.updateDialogsCount = asyncThrottle(() => __awaiter(this, void 0, void 0, function* () {
            if (!this.dialogsCountI18nEl)
                return;
            const { count } = yield this.managers.dialogsStorage.getDialogs({ filterId: this.peerId, limit: 1 });
            this.dialogsCountI18nEl.replaceWith(this.dialogsCountI18nEl = this.getTopicsCountI18n(count));
        }), 0);
    }
    syncInit() {
        super.syncInit();
        this.middlewareHelper.get().onClean(() => {
            this.updateDialogsCount.clear();
        });
        this.container.classList.add('topic-dialogs-override');
        const autonomousList = new AutonomousBotforumTopicList({ peerId: this.peerId, appDialogsManager });
        autonomousList.scrollable = this.scrollable;
        const sortedList = autonomousList.sortedList = new SortedDialogList({
            itemSize: 64,
            noAvatar: true,
            appDialogsManager,
            scrollable: this.scrollable,
            managers: rootScope.managers,
            requestItemForIdx: autonomousList.requestItemForIdx,
            onListShrinked: autonomousList.onListShrinked,
            indexKey: 'index_0',
            virtualFilterId: this.peerId
        });
        sortedList.addPinned(this.peerId);
        const list = autonomousList.sortedList.list;
        autonomousList.bindScrollable();
        this.xd = autonomousList;
        appDialogsManager.setListClickListener({ list, onFound: null, withContext: true });
        this.scrollable.append(list);
        this.listenerSetter.add(rootScope)('history_reload', (peerId) => {
            if (this.peerId !== peerId) {
                return;
            }
            this.xd.fullReset();
        });
        this.listenerSetter.add(rootScope)('user_update', (userId) => {
            var _a;
            if (this.peerId !== userId.toPeerId()) {
                return;
            }
            const user = apiManagerProxy.getUser(userId);
            if ((user === null || user === void 0 ? void 0 : user._) === 'user' && !((_a = user === null || user === void 0 ? void 0 : user.pFlags) === null || _a === void 0 ? void 0 : _a.bot_forum_view)) {
                appDialogsManager.toggleForumTab(undefined, this);
            }
        });
        this.listenerSetter.add(rootScope)('dialogs_multiupdate', (dialogs) => {
            for (const [peerId, { dialog, topics }] of dialogs) {
                if (isDialog(dialog) && dialog.peerId === this.peerId) {
                    this.updateAllChatsDialog(dialog);
                }
                if (peerId === this.peerId && (topics === null || topics === void 0 ? void 0 : topics.size)) {
                    this.updateDialogsCount();
                }
            }
        });
        this.listenerSetter.add(rootScope)('dialog_drop', (dialog) => {
            if (this.peerId !== dialog.peerId)
                return;
            this.updateDialogsCount();
        });
        this.listenerSetter.add(rootScope)('dialog_draft', ({ dialog }) => {
            if (!isDialog(dialog) || dialog.peerId !== this.peerId)
                return;
            this.updateAllChatsDialog(dialog);
        });
    }
    updateAllChatsDialog(dialog) {
        const dialogElement = this.xd.getDialogElement(this.peerId);
        if (!dialogElement) {
            return;
        }
        appDialogsManager.setLastMessageN({
            dialog,
            dialogElement,
            setUnread: true
        });
    }
    asyncInit() {
        const _super = Object.create(null, {
            asyncInit: { get: () => super.asyncInit }
        });
        return __awaiter(this, void 0, void 0, function* () {
            yield _super.asyncInit.call(this);
            const middleware = this.middlewareHelper.get();
            const peerId = this.peerId;
            const wrapPromiseWithMiddleware = middlewarePromise(middleware);
            try {
                const { peerTitle, dialogs } = yield wrapPromiseWithMiddleware(namedPromises({
                    peerTitle: wrapPeerTitle({
                        peerId,
                        withIcons: true,
                        dialog: true,
                        wrapOptions: { middleware }
                    }),
                    dialogs: this.managers.dialogsStorage.getDialogs({
                        filterId: this.peerId,
                        limit: 1
                    })
                }));
                this.title.append(peerTitle);
                this.subtitle.append(this.dialogsCountI18nEl = this.getTopicsCountI18n(dialogs ? dialogs.count : null));
            }
            catch (_a) { }
        });
    }
    getTopicsCountI18n(count) {
        if (count === 0) {
            return i18n('NoTopics');
        }
        return i18n('TopicsCount', [count ? count + '' : '~']);
    }
}
