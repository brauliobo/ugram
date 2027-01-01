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
import { getForumTopics } from '@stores/dialogs';
import { AutonomousDialogListBase } from '@components/autonomousDialogList/base';
import backend, {BACKEND_EVENTS} from '@backend';
export class AutonomousBotforumTopicList extends AutonomousDialogListBase {
    constructor(_a) {
        var { peerId } = _a, args = __rest(_a, ["peerId"]);
        super(args);
        this.peerId = peerId;
        this.placeholderOptions = {
            avatarSize: 0,
            marginVertical: 5,
            totalHeight: 64
        };
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.PEER_TYPINGS, async({ peerId, threadId, typings }) => {
            if (!threadId || this.peerId !== peerId) {
                return;
            }
            const dialog = await backend.forums.getTopic({peerId, topicId: threadId, cachedOnly: true});
            if (!dialog)
                return;
            if (typings.length) {
                this.setTyping(dialog);
            }
            else {
                this.unsetTyping(dialog);
            }
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOGS_MULTIUPDATE, (dialogs) => {
            for (const [peerId, { topics }] of dialogs) {
                if (peerId !== this.peerId || !(topics === null || topics === void 0 ? void 0 : topics.size)) {
                    continue;
                }
                topics.forEach((forumTopic) => {
                    this.updateDialog(forumTopic);
                });
            }
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOG_UNREAD, ({ dialog }) => {
            if (!backend.model.dialog.isForumTopic(dialog) || dialog.peerId !== this.peerId) {
                return;
            }
            this.appDialogsManager.setUnreadMessagesN({ dialog, dialogElement: this.getDialogElement(this.getDialogKey(dialog)) });
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOG_DROP, (dialog) => {
            if (!backend.model.dialog.isForumTopic(dialog) || dialog.peerId !== this.peerId) {
                return;
            }
            this.deleteDialogByKey(this.getDialogKey(dialog));
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOG_DRAFT, ({ dialog, drop }) => {
            if (!backend.model.dialog.isForumTopic(dialog) || dialog.peerId !== this.peerId) {
                return;
            }
            if (drop) {
                this.deleteDialog(dialog);
            }
            else {
                this.updateDialog(dialog);
            }
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOG_NOTIFY_SETTINGS, async(dialog) => {
            if (dialog.peerId !== this.peerId) {
                return;
            }
            if (backend.model.dialog.isDialog(dialog)) {
                const all = this.sortedList.getAllDialogElementsMap();
                const entries = [...all.entries()];
                const promises = entries.map(([id]) => backend.forums.getTopic({peerId: this.peerId, topicId: id, cachedOnly: true}));
                const topics = await Promise.all(promises);
                entries.forEach(([id, element], idx) => {
                    this.appDialogsManager.setUnreadMessagesN({ dialog: topics[idx], dialogElement: element }); // возможно это не нужно, но нужно менять is-muted
                });
                return;
            }
            this.appDialogsManager.setUnreadMessagesN({ dialog, dialogElement: this.getDialogElement(this.getDialogKey(dialog)) }); // возможно это не нужно, но нужно менять is-muted
        }));
    }
    getDialogKey(dialog) {
        return dialog.id;
    }
    getDialogKeyFromElement(element) {
        return +element.dataset.threadId;
    }
    getDialogFromElement(element) {
        return backend.forums.getTopic({peerId: +element.dataset.peerId, topicId: +element.dataset.threadId, cachedOnly: true});
    }
    getFilterId() {
        return this.peerId;
    }
    getLocalDialogs() {
        return getForumTopics(this.peerId);
    }
    canUpdateDialog(dialog) {
        if (backend.model.dialog.isHidden(dialog))
            return false;
        return super.canUpdateDialog(dialog);
    }
}
