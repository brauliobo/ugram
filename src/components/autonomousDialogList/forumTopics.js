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
import { isDialog, isForumTopic } from '@appManagers/utils/dialogs/isDialog';
import { CAN_HIDE_TOPIC } from '@appManagers/constants';
import rootScope from '@lib/rootScope';
import { AutonomousDialogListBase } from '@components/autonomousDialogList/base';
import { getForumTopicDialogsOptions, normalizeForumTopicSearchQuery } from '@components/autonomousDialogList/forumTopicSearch';
export class AutonomousForumTopicList extends AutonomousDialogListBase {
    constructor(_a) {
        var { peerId } = _a, args = __rest(_a, ["peerId"]);
        super(args);
        this.peerId = peerId;
        this.skipMigrated = !!CAN_HIDE_TOPIC;
        this.placeholderOptions = {
            avatarSize: 0,
            marginVertical: 5,
            totalHeight: 64
        };
        this.listenerSetter.add(rootScope)('peer_typings', (_a) => __awaiter(this, [_a], void 0, function* ({ peerId, threadId, typings }) {
            if (!threadId || this.peerId !== peerId) {
                return;
            }
            const dialog = yield this.managers.dialogsStorage.getForumTopic(peerId, threadId);
            if (!dialog)
                return;
            if (typings.length) {
                this.setTyping(dialog);
            }
            else {
                this.unsetTyping(dialog);
            }
        }));
        this.listenerSetter.add(rootScope)('dialogs_multiupdate', (dialogs) => {
            for (const [peerId, { topics }] of dialogs) {
                if (peerId !== this.peerId || !(topics === null || topics === void 0 ? void 0 : topics.size)) {
                    continue;
                }
                topics.forEach((forumTopic) => {
                    this.updateDialog(forumTopic);
                });
            }
        });
        this.listenerSetter.add(rootScope)('dialog_unread', ({ dialog }) => {
            if (!isForumTopic(dialog) || dialog.peerId !== this.peerId) {
                return;
            }
            this.appDialogsManager.setUnreadMessagesN({ dialog, dialogElement: this.getDialogElement(this.getDialogKey(dialog)) });
        });
        this.listenerSetter.add(rootScope)('dialog_notify_settings', (dialog) => __awaiter(this, void 0, void 0, function* () {
            if (dialog.peerId !== this.peerId) {
                return;
            }
            if (isDialog(dialog)) {
                const all = this.sortedList.getAllDialogElementsMap();
                const entries = [...all.entries()];
                const promises = entries.map(([id]) => this.managers.dialogsStorage.getForumTopic(this.peerId, id));
                const topics = yield Promise.all(promises);
                entries.forEach(([id, element], idx) => {
                    this.appDialogsManager.setUnreadMessagesN({ dialog: topics[idx], dialogElement: element }); // возможно это не нужно, но нужно менять is-muted
                });
                return;
            }
            this.appDialogsManager.setUnreadMessagesN({ dialog, dialogElement: this.getDialogElement(this.getDialogKey(dialog)) }); // возможно это не нужно, но нужно менять is-muted
        }));
        this.listenerSetter.add(rootScope)('dialog_drop', (dialog) => {
            if (!isForumTopic(dialog) || dialog.peerId !== this.peerId) {
                return;
            }
            this.deleteDialogByKey(this.getDialogKey(dialog));
        });
        this.listenerSetter.add(rootScope)('dialog_draft', ({ dialog, drop }) => {
            if (!isForumTopic(dialog) || dialog.peerId !== this.peerId) {
                return;
            }
            if (drop) {
                this.deleteDialog(dialog);
            }
            else {
                this.updateDialog(dialog);
            }
        });
    }
    getDialogKey(dialog) {
        return dialog.id;
    }
    getDialogKeyFromElement(element) {
        return +element.dataset.threadId;
    }
    getDialogFromElement(element) {
        return this.managers.dialogsStorage.getForumTopic(+element.dataset.peerId, +element.dataset.threadId);
    }
    getFilterId() {
        return this.peerId;
    }
    getDialogsOptions(offsetIndex, limit) {
        return getForumTopicDialogsOptions(super.getDialogsOptions(offsetIndex, limit), this.query);
    }
    setQuery(query) {
        query = normalizeForumTopicSearchQuery(query);
        if (this.query === query) {
            return;
        }
        this.query = query;
        return this.fullReset();
    }
    canUpdateDialog(dialog) {
        if (dialog.pFlags.hidden)
            return false;
        return super.canUpdateDialog(dialog);
    }
}
