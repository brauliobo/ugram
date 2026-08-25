var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
import { isDialog } from '@appManagers/utils/dialogs/isDialog';
import { AutonomousDialogListBase } from '@components/autonomousDialogList/base';
import { ChatType } from '@components/chat/chatType';
import noop from '@helpers/noop';
import positionElementByIndex from '@helpers/dom/positionElementByIndex';
import createCommunityDialogElement from '@components/autonomousDialogList/createCommunityDialogElement';
import Icon from '@components/icon';
import { getCommunityServiceTitle } from '@components/wrappers/getCommunityServiceMessageKey';
import appImManager from '@lib/appImManager';
import rootScope from '@lib/rootScope';
import {communitiesStore} from '@stores/communities';
import styles from '@components/forumTab/communityChats.module.scss';
export class AutonomousCommunityDialogList extends AutonomousDialogListBase {
    constructor(_a) {
        var { communityId, middleware } = _a, options = __rest(_a, ["communityId", "middleware"]);
        super(options);
        this.dialogElements = new Map();
        this.items = new Map();
        this.itemPositions = new Map();
        this.dialogInitPromises = new Map();
        this.previewDates = new Map();
        this.previewGenerations = new Map();
        this.previewMids = new Map();
        this.previewPromises = new Map();
        this.previewHydrationPeerIds = new Set();
        this.forcedPreviewHydrationPeerIds = new Set();
        this.previewHydrationGenerations = new Map();
        this.previewHydrationScheduled = false;
        this.hiddenPeerIcons = new Map();
        this.previewCommunitySubscriptions = new Map();
        this.communityId = communityId;
        this.middleware = middleware;
        this.middleware.onClean(() => {
            this.previewHydrationPeerIds.clear();
            this.forcedPreviewHydrationPeerIds.clear();
            this.previewHydrationGenerations.clear();
            for (const peerId of this.previewCommunitySubscriptions.keys()) {
                this.clearCommunityPreviewSubscription(peerId);
            }
        });
        this.lists = {
            joined: this.appDialogsManager.createChatList(),
            viewable: this.appDialogsManager.createChatList()
        };
        for (const kind of ['joined', 'viewable']) {
            const list = this.lists[kind];
            list.dataset.communitySection = kind;
            this.appDialogsManager.setListClickListener({
                list,
                withContext: true
            });
        }
        this.listenerSetter.add(appImManager)('peer_changed', (chat) => {
            for (const [peerId, dialogElement] of this.dialogElements) {
                this.syncDialogActive(peerId, dialogElement, chat);
            }
        });
        this.listenerSetter.add(rootScope)('peer_typings', (_a) => __awaiter(this, [_a], void 0, function* ({ peerId, typings }) {
            if (!this.dialogElements.has(peerId)) {
                return;
            }
            const dialog = yield this.managers.appMessagesManager
                .getDialogOnly(peerId)
                .catch(() => undefined);
            if (!dialog) {
                return;
            }
            if (typings.length) {
                yield this.setTyping(dialog).catch(noop);
            }
            else {
                this.unsetTyping(dialog);
            }
        }));
        this.listenerSetter.add(rootScope)('dialog_flush', ({ dialog }) => {
            if (isDialog(dialog)) {
                this.updateDialog(dialog);
            }
        });
        this.listenerSetter.add(rootScope)('dialogs_multiupdate', (dialogs) => {
            for (const [, { dialog }] of dialogs) {
                if (isDialog(dialog)) {
                    this.updateDialog(dialog);
                }
            }
        });
        this.listenerSetter.add(rootScope)('dialog_unread', ({ dialog }) => {
            if (isDialog(dialog)) {
                this.updateDialog(dialog);
            }
        });
        this.listenerSetter.add(rootScope)('dialog_notify_settings', (dialog) => {
            if (isDialog(dialog)) {
                this.updateDialog(dialog);
            }
        });
        this.listenerSetter.add(rootScope)('dialog_draft', ({ dialog }) => {
            if (isDialog(dialog)) {
                this.updateDialog(dialog);
            }
        });
        this.listenerSetter.add(rootScope)('dialog_drop', (dialog) => {
            if (isDialog(dialog) && this.dialogElements.has(dialog.peerId)) {
                const promise = this.appDialogsManager.initDialog(this.dialogElements.get(dialog.peerId), this.getDialogOptions(dialog.peerId));
                this.dialogInitPromises.set(dialog.peerId, promise);
                void promise.catch(noop);
            }
        });
        const updateHistoryPreview = (message) => {
            const dialogElement = this.dialogElements.get(message.peerId);
            if (!dialogElement ||
                dialogElement.dom.listEl.dataset.communityChatKind !== 'viewable') {
                return;
            }
            const currentMid = this.previewMids.get(message.peerId) || 0;
            if (currentMid && message.mid < currentMid) {
                return;
            }
            const generation = this.bumpPreviewGeneration(message.peerId);
            this.previewMids.set(message.peerId, message.mid);
            void this.setViewablePreview(message.peerId, message, generation).catch(noop);
        };
        this.listenerSetter.add(rootScope)('history_append', ({ message }) => {
            updateHistoryPreview(message);
        });
        this.listenerSetter.add(rootScope)('history_update', ({ message }) => {
            updateHistoryPreview(message);
        });
        this.listenerSetter.add(rootScope)('history_multiappend', (message) => {
            updateHistoryPreview(message);
        });
        this.listenerSetter.add(rootScope)('history_delete', ({ peerId, msgs }) => {
            const dialogElement = this.dialogElements.get(peerId);
            const previewMid = this.previewMids.get(peerId);
            if (previewMid &&
                msgs.has(previewMid) &&
                (dialogElement === null || dialogElement === void 0 ? void 0 : dialogElement.dom.listEl.dataset.communityChatKind) === 'viewable') {
                this.queueViewablePreviewHydration(peerId, true);
            }
        });
        this.listenerSetter.add(rootScope)('user_update', (userId) => __awaiter(this, void 0, void 0, function* () {
            var _a, _b;
            const peerId = userId.toPeerId();
            const dialogElement = this.dialogElements.get(peerId);
            if (!((_a = dialogElement === null || dialogElement === void 0 ? void 0 : dialogElement.dom.avatarEl) === null || _a === void 0 ? void 0 : _a.node)) {
                return;
            }
            const status = yield this.managers.appUsersManager
                .getUserStatus(userId)
                .catch(() => undefined);
            if (this.dialogElements.get(peerId) === dialogElement) {
                (_b = this.appDialogsManager.xd) === null || _b === void 0 ? void 0 : _b.setOnlineStatus(dialogElement.dom.avatarEl.node, (status === null || status === void 0 ? void 0 : status._) === 'userStatusOnline');
            }
        }));
        this.listenerSetter.add(rootScope)('chat_update', (chatId) => {
            var _a;
            const peerId = chatId.toPeerId(true);
            const dialogElement = this.dialogElements.get(peerId);
            if (dialogElement) {
                (_a = this.appDialogsManager.xd) === null || _a === void 0 ? void 0 : _a.processDialogForCallStatus(peerId, dialogElement.dom);
            }
        });
        this.listenerSetter.add(rootScope)('auto_delete_period_update', ({ peerId, period }) => {
            var _a, _b;
            (_b = (_a = this.dialogElements.get(peerId)) === null || _a === void 0 ? void 0 : _a.dom.avatarEl) === null || _b === void 0 ? void 0 : _b.setAutoDeletePeriod(period);
        });
    }
    getDialogOptions(peerId) {
        return {
            peerId,
            isBatch: true,
            isMainList: false,
            controlled: true,
            dontSetActive: true,
            meAsSaved: true,
            wrapOptions: { middleware: this.middleware }
        };
    }
    removeDialogElement(peerId, dialogElement) {
        var _a;
        (_a = this.hiddenPeerIcons.get(peerId)) === null || _a === void 0 ? void 0 : _a.remove();
        this.hiddenPeerIcons.delete(peerId);
        this.dialogElements.delete(peerId);
        this.items.delete(peerId);
        this.itemPositions.delete(peerId);
        this.previewDates.delete(peerId);
        this.previewGenerations.delete(peerId);
        this.previewMids.delete(peerId);
        this.previewPromises.delete(peerId);
        this.previewHydrationPeerIds.delete(peerId);
        this.forcedPreviewHydrationPeerIds.delete(peerId);
        this.previewHydrationGenerations.delete(peerId);
        this.dialogInitPromises.delete(peerId);
        this.clearCommunityPreviewSubscription(peerId);
        this.appDialogsManager.setDialogActive(dialogElement.dom.listEl, false);
        dialogElement.remove();
    }
    syncDialogActive(peerId, dialogElement, chat = appImManager.chat) {
        const active = !!chat &&
            appImManager.isSamePeer(chat, {
                peerId,
                type: ChatType.Chat
            });
        this.appDialogsManager.setDialogActive(dialogElement.dom.listEl, active);
    }
    syncHiddenPeerIcon(item, dialogElement) {
        let icon = this.hiddenPeerIcons.get(item.peerId);
        if (item.linked.visible !== false) {
            icon === null || icon === void 0 ? void 0 : icon.remove();
            this.hiddenPeerIcons.delete(item.peerId);
            return;
        }
        if (!icon) {
            icon = Icon('eye2', 'inline-icon', 'inline-icon-right', styles.HiddenPeerIcon);
            this.hiddenPeerIcons.set(item.peerId, icon);
        }
        const { mutedIcon, titleSpanContainer } = dialogElement.dom;
        const before = (mutedIcon === null || mutedIcon === void 0 ? void 0 : mutedIcon.parentElement) === titleSpanContainer ?
            mutedIcon :
            null;
        // reinserting an already placed icon would restart its animations
        if (icon.parentElement !== titleSpanContainer ||
            icon.nextSibling !== before) {
            titleSpanContainer.insertBefore(icon, before);
        }
    }
    sortList(kind) {
        const list = this.lists[kind];
        const items = [...this.items.values()]
            .filter((item) => item.kind === kind)
            .sort((a, b) => {
            if (kind === 'viewable') {
                const dateDelta = (this.previewDates.get(b.peerId) || 0) -
                    (this.previewDates.get(a.peerId) || 0);
                if (dateDelta) {
                    return dateDelta;
                }
            }
            return (this.itemPositions.get(a.peerId) || 0) -
                (this.itemPositions.get(b.peerId) || 0);
        });
        // position, don't reappend: moving a row that is already in place would
        // detach it from the DOM and restart everything rendered inside it
        let position = 0;
        for (const item of items) {
            const dialogElement = this.dialogElements.get(item.peerId);
            if (dialogElement) {
                positionElementByIndex(dialogElement.dom.listEl, list, position++);
            }
        }
    }
    setViewablePreview(peerId, lastMessage, generation) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b;
            const dialogElement = this.dialogElements.get(peerId);
            if (!dialogElement ||
                dialogElement.dom.listEl.dataset.communityChatKind !== 'viewable') {
                return;
            }
            yield ((_a = this.dialogInitPromises.get(peerId)) === null || _a === void 0 ? void 0 : _a.catch(noop));
            const dialog = ((_b = this.items.get(peerId)) === null || _b === void 0 ? void 0 : _b.dialog) || {
                _: 'dialog',
                peerId,
                pFlags: {}
            };
            if (this.previewGenerations.get(peerId) !== generation ||
                this.dialogElements.get(peerId) !== dialogElement ||
                dialogElement.dom.listEl.dataset.communityChatKind !== 'viewable') {
                return;
            }
            yield this.appDialogsManager.setLastMessageN({
                dialog,
                dialogElement,
                lastMessage,
                setUnread: true
            });
            if (this.previewGenerations.get(peerId) === generation &&
                this.dialogElements.get(peerId) === dialogElement) {
                this.previewMids.set(peerId, lastMessage.mid);
                this.previewDates.set(peerId, lastMessage.date);
                this.syncCommunityPreviewSubscription(peerId, lastMessage, dialogElement);
                this.sortList('viewable');
            }
        });
    }
    clearCommunityPreviewSubscription(peerId) {
        const subscription = this.previewCommunitySubscriptions.get(peerId);
        if (!subscription) {
            return;
        }
        this.previewCommunitySubscriptions.delete(peerId);
        subscription.dispose();
    }
    syncCommunityPreviewSubscription(peerId, message, dialogElement) {
        const action = message._ === 'messageService' ?
            message.action :
            undefined;
        const communityId = (action === null || action === void 0 ? void 0 : action._) === 'messageActionChangeCommunity' &&
            action.community_id !== undefined &&
            action.community_id !== 0 &&
            action.community_id !== '0' ?
            Math.abs(+action.community_id) :
            undefined;
        const current = this.previewCommunitySubscriptions.get(peerId);
        if (communityId === undefined ||
            dialogElement.dom.listEl.dataset.communityChatKind !== 'viewable') {
            this.clearCommunityPreviewSubscription(peerId);
            return;
        }
        if ((current === null || current === void 0 ? void 0 : current.communityId) === communityId &&
            current.mid === message.mid) {
            return;
        }
        this.clearCommunityPreviewSubscription(peerId);
        const community = communitiesStore.useCommunity(communityId);
        let previousTitle = getCommunityServiceTitle(community.getSnapshot()) || '';
        const refresh = () => {
            const nextTitle = getCommunityServiceTitle(community.getSnapshot()) || '';
            if(nextTitle === previousTitle) return;
            previousTitle = nextTitle;
            if (this.previewMids.get(peerId) !== message.mid ||
                this.dialogElements.get(peerId) !== dialogElement ||
                dialogElement.dom.listEl.dataset.communityChatKind !== 'viewable') {
                return;
            }
            void this.setViewablePreview(peerId, message, this.bumpPreviewGeneration(peerId));
        };
        const unsubscribe = communitiesStore.subscribe(refresh);
        const dispose = () => unsubscribe();
        this.previewCommunitySubscriptions.set(peerId, {
            communityId,
            dispose,
            mid: message.mid
        });
    }
    bumpPreviewGeneration(peerId) {
        const generation = (this.previewGenerations.get(peerId) || 0) + 1;
        this.previewGenerations.set(peerId, generation);
        return generation;
    }
    clearViewablePreview(peerId, generation) {
        return __awaiter(this, void 0, void 0, function* () {
            const dialogElement = this.dialogElements.get(peerId);
            if (!this.previewMids.has(peerId) ||
                this.previewGenerations.get(peerId) !== generation ||
                (dialogElement === null || dialogElement === void 0 ? void 0 : dialogElement.dom.listEl.dataset.communityChatKind) !== 'viewable') {
                return;
            }
            this.previewMids.delete(peerId);
            this.previewDates.delete(peerId);
            this.clearCommunityPreviewSubscription(peerId);
            yield this.appDialogsManager.setLastMessageN({
                dialog: {
                    _: 'dialog',
                    peerId,
                    pFlags: {}
                },
                dialogElement,
                setUnread: true
            });
            this.sortList('viewable');
        });
    }
    queueViewablePreviewHydration(peerId, force = false) {
        if (!force &&
            (this.previewPromises.has(peerId) ||
                this.previewHydrationPeerIds.has(peerId))) {
            return;
        }
        this.previewHydrationPeerIds.add(peerId);
        this.previewHydrationGenerations.set(peerId, this.bumpPreviewGeneration(peerId));
        if (force) {
            this.forcedPreviewHydrationPeerIds.add(peerId);
        }
        if (this.previewHydrationScheduled) {
            return;
        }
        this.previewHydrationScheduled = true;
        queueMicrotask(() => this.flushViewablePreviewHydrations());
    }
    flushViewablePreviewHydrations() {
        this.previewHydrationScheduled = false;
        if (!this.middleware()) {
            return;
        }
        const peerIds = [...this.previewHydrationPeerIds].filter((peerId) => {
            var _a;
            return ((_a = this.items.get(peerId)) === null || _a === void 0 ? void 0 : _a.kind) === 'viewable';
        });
        const forcedPeerIds = new Set(this.forcedPreviewHydrationPeerIds);
        const generations = new Map(peerIds.map((peerId) => [
            peerId,
            this.previewHydrationGenerations.get(peerId)
        ]));
        this.previewHydrationPeerIds.clear();
        this.forcedPreviewHydrationPeerIds.clear();
        this.previewHydrationGenerations.clear();
        if (!peerIds.length) {
            return;
        }
        const applyPreviews = (previews, clearMissing) => __awaiter(this, void 0, void 0, function* () {
            const previewsByPeerId = new Map(previews.map((preview) => [preview.peerId, preview]));
            yield Promise.all(peerIds.map((peerId) => __awaiter(this, void 0, void 0, function* () {
                const generation = generations.get(peerId);
                const preview = previewsByPeerId.get(peerId);
                const item = this.items.get(peerId);
                if ((preview === null || preview === void 0 ? void 0 : preview.dialog) &&
                    (item === null || item === void 0 ? void 0 : item.kind) === 'viewable' &&
                    this.previewGenerations.get(peerId) === generation) {
                    item.dialog = preview.dialog;
                }
                if ((preview === null || preview === void 0 ? void 0 : preview.lastMessage) &&
                    this.previewMids.get(peerId) !== preview.lastMessage.mid) {
                    yield this.setViewablePreview(peerId, preview.lastMessage, generation);
                }
                else if (clearMissing &&
                    !(preview === null || preview === void 0 ? void 0 : preview.lastMessage) &&
                    (forcedPeerIds.has(peerId) ||
                        this.previewMids.has(peerId))) {
                    yield this.clearViewablePreview(peerId, generation);
                }
            })));
        });
        const cachedPromise = Promise.resolve(this.managers.appMessagesManager.getConversationPreviews(peerIds)).then((previews) => applyPreviews(previews, false)).catch(noop);
        const loadPromise = Promise.resolve(this.managers.appMessagesManager.loadConversationPreviews(peerIds)).then((previews) => applyPreviews(previews, true)).catch(noop);
        const promise = Promise.all([
            cachedPromise,
            loadPromise
        ]).then(() => undefined).finally(() => {
            for (const peerId of peerIds) {
                if (this.previewPromises.get(peerId) === promise) {
                    this.previewPromises.delete(peerId);
                }
            }
        });
        for (const peerId of peerIds) {
            this.previewPromises.set(peerId, promise);
        }
    }
    getList(kind) {
        return this.lists[kind];
    }
    setItems(items) {
        var _a, _b, _c, _d;
        const nextPeerIds = new Set(items.map((item) => item.peerId));
        for (const [peerId, dialogElement] of this.dialogElements) {
            if (nextPeerIds.has(peerId)) {
                continue;
            }
            this.removeDialogElement(peerId, dialogElement);
        }
        this.items.clear();
        this.itemPositions.clear();
        items.forEach((item, position) => {
            this.items.set(item.peerId, item);
            this.itemPositions.set(item.peerId, position);
        });
        for (const item of items) {
            let dialogElement = this.dialogElements.get(item.peerId);
            let created = false;
            if (!dialogElement) {
                created = true;
                const initialDialog = item.dialog || {
                    _: 'dialog',
                    peerId: item.peerId,
                    pFlags: {}
                };
                dialogElement = createCommunityDialogElement(this.appDialogsManager, item.peerId, { middleware: this.middleware }, {
                    autoDeletePeriod: (_a = item.dialog) === null || _a === void 0 ? void 0 : _a.ttl_period,
                    dialog: initialDialog,
                    dontSetActive: item.kind === 'viewable',
                    lastMessage: item.kind === 'viewable' ?
                        item.lastMessage :
                        undefined,
                    onInitPromise: (promise) => {
                        this.dialogInitPromises.set(item.peerId, promise);
                    }
                });
                dialogElement.dom.listEl.dataset.communityId = '' + this.communityId;
                this.dialogElements.set(item.peerId, dialogElement);
            }
            const { listEl } = dialogElement.dom;
            if (listEl.dataset.communityChatKind !== item.kind) {
                listEl.dataset.communityChatKind = item.kind;
            }
            dialogElement.setMuted(!!item.muted, 0);
            (_b = dialogElement.dom.avatarEl) === null || _b === void 0 ? void 0 : _b.setAutoDeletePeriod(((_c = item.dialog) === null || _c === void 0 ? void 0 : _c.ttl_period) || 0);
            this.syncHiddenPeerIcon(item, dialogElement);
            this.syncDialogActive(item.peerId, dialogElement);
            if (item.kind === 'viewable') {
                const { lastMessage } = item;
                if (lastMessage &&
                    this.previewMids.get(item.peerId) !== lastMessage.mid) {
                    const generation = this.bumpPreviewGeneration(item.peerId);
                    this.previewMids.set(item.peerId, lastMessage.mid);
                    if (created) {
                        this.previewDates.set(item.peerId, lastMessage.date);
                        const initPromise = this.dialogInitPromises.get(item.peerId);
                        void (initPromise === null || initPromise === void 0 ? void 0 : initPromise.then(() => {
                            if (this.dialogElements.get(item.peerId) === dialogElement &&
                                this.previewMids.get(item.peerId) === lastMessage.mid &&
                                dialogElement.dom.listEl.dataset.communityChatKind ===
                                    'viewable') {
                                this.syncCommunityPreviewSubscription(item.peerId, lastMessage, dialogElement);
                            }
                        }).catch(noop));
                    }
                    else {
                        void this.setViewablePreview(item.peerId, lastMessage, generation).catch(noop);
                    }
                }
                else if (!((_d = item.dialog) === null || _d === void 0 ? void 0 : _d.top_message)) {
                    this.queueViewablePreviewHydration(item.peerId);
                }
                else if (this.previewMids.get(item.peerId) !== item.dialog.top_message) {
                    const generation = this.bumpPreviewGeneration(item.peerId);
                    this.previewMids.set(item.peerId, item.dialog.top_message);
                    void Promise.resolve(this.managers.appMessagesManager.getMessageByPeer(item.peerId, item.dialog.top_message)).then((message) => __awaiter(this, void 0, void 0, function* () {
                        if (!message &&
                            this.previewGenerations.get(item.peerId) === generation &&
                            this.previewMids.get(item.peerId) === item.dialog.top_message &&
                            this.dialogElements.get(item.peerId) === dialogElement) {
                            this.previewMids.delete(item.peerId);
                            this.queueViewablePreviewHydration(item.peerId);
                            return;
                        }
                        if (message) {
                            yield this.setViewablePreview(item.peerId, message, generation);
                        }
                    })).catch(noop);
                }
            }
            else {
                this.bumpPreviewGeneration(item.peerId);
                this.previewMids.delete(item.peerId);
                this.previewDates.delete(item.peerId);
                this.clearCommunityPreviewSubscription(item.peerId);
            }
        }
        this.sortList('joined');
        this.sortList('viewable');
    }
    getDialogKey(dialog) {
        return dialog.peerId;
    }
    getDialogKeyFromElement(element) {
        return +element.dataset.peerId;
    }
    getDialogFromElement(element) {
        return this.managers.appMessagesManager.getDialogOnly(this.getDialogKeyFromElement(element));
    }
    getDialogElement(peerId) {
        return this.dialogElements.get(peerId);
    }
    updateDialog(dialog) {
        const dialogElement = this.dialogElements.get(dialog.peerId);
        if (!dialogElement) {
            return;
        }
        const generation = this.bumpPreviewGeneration(dialog.peerId);
        void this.appDialogsManager.setLastMessageN({
            dialog,
            dialogElement,
            setUnread: true
        }).then(() => {
            if (this.previewGenerations.get(dialog.peerId) === generation &&
                dialogElement.dom.listEl.dataset.communityChatKind === 'viewable') {
                if (dialog.top_message) {
                    this.previewMids.set(dialog.peerId, dialog.top_message);
                }
                else {
                    this.previewMids.delete(dialog.peerId);
                }
            }
        });
    }
    onChatsScroll() {
    }
    destroy() {
        this.listenerSetter.removeAll();
        for (const [peerId, dialogElement] of this.dialogElements) {
            this.removeDialogElement(peerId, dialogElement);
        }
        this.lists.joined.remove();
        this.lists.viewable.remove();
        this.previewGenerations.clear();
        this.previewMids.clear();
        this.previewPromises.clear();
        this.dialogInitPromises.clear();
    }
}
