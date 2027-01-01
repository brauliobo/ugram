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
import { getForumTopicDialogsOptions, normalizeForumTopicSearchQuery } from '@components/autonomousDialogList/forumTopicSearch';
import backend, {BACKEND_EVENTS} from '@backend';
export class AutonomousForumTopicList extends AutonomousDialogListBase {
    constructor(_a) {
        var { peerId } = _a, args = __rest(_a, ["peerId"]);
        super(args);
        this.peerId = peerId;
        this.queryGeneration = 0;
        this.skipMigrated = false;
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
    getDialogsOptions(offsetIndex, limit) {
        return getForumTopicDialogsOptions(super.getDialogsOptions(offsetIndex, limit), this.query);
    }
    setQuery(query) {
        query = normalizeForumTopicSearchQuery(query);
        if(this.query === query) {
            return;
        }
        this.query = query;
        const generation = ++this.queryGeneration;
        this.reset();
        const limit = this.guessLoadCount();
        return backend.dialogs.getDialogs(this.getDialogsOptions(undefined, limit))
            .then(async(result) => {
                if(generation !== this.queryGeneration || !this.sortedList) {
                    return;
                }
                const topics = result?.dialogs || [];
                const nextKeys = new Set(topics.map((topic) => this.getDialogKey(topic)));
                this.cursorFetcher.reset();
                this.sortedList.totalCount = 0;
                this.sortedList.updateTotalCount();
                for(const existingKey of [...this.sortedList.getAllDialogElementsMap().keys()]) {
                    if(!nextKeys.has(existingKey)) {
                        this.sortedList.delete(existingKey, false);
                    }
                }
                if(topics.length) {
                    await this.reconcileFetchedDialogs(topics, result.count);
                } else {
                    this.sortedList.totalCount = result?.count || 0;
                    this.sortedList.updateTotalCount();
                }
                if(generation !== this.queryGeneration) {
                    return;
                }
                this.loadedDialogsAtLeastOnce = true;
                this.hasReachedTheEnd = !!result?.isEnd;
                this.placeholder?.detach(this.sortedList.itemsLength());
            });
    }
    canUpdateDialog(dialog) {
        if (backend.model.dialog.isHidden(dialog))
            return false;
        return super.canUpdateDialog(dialog);
    }
}
