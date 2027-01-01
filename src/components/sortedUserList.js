import appDialogsManager from '@lib/appDialogsManager';
import { getHeavyAnimationPromise } from '@hooks/useHeavyAnimationCheck';
import isInDOM from '@helpers/dom/isInDOM';
import positionElementByIndex from '@helpers/dom/positionElementByIndex';
import replaceContent from '@helpers/dom/replaceContent';
import { fastRaf } from '@helpers/schedulers';
import SortedList from '@helpers/sortedList';
import safeAssign from '@helpers/object/safeAssign';
import getUserStatusString from '@components/wrappers/getUserStatusString';
import getChatMembersString from '@components/wrappers/getChatMembersString';
import wrapParticipantRank from '@components/wrappers/participantRank';
import backend from '@backend';
class SortedUserList extends SortedList {
    constructor(options) {
        super({
            getIndex: options.getIndex || ((element) => element.id.isAnyChat() ? 0 : (backend.model.peer.statusSortKey(backend.peers.peek(element.id)) ?? 0)),
            onDelete: (element) => {
                var _a;
                element.dialogElement.remove();
                (_a = this.onListLengthChange) === null || _a === void 0 ? void 0 : _a.call(this);
            },
            onUpdate: options.onUpdate || (async (element) => {
                if (element.id.isAnyChat()) {
                    const status = await getChatMembersString(element.id.toChatId());
                    replaceContent(element.dom.lastMessageSpan, status);
                }
                else {
                    const status = getUserStatusString(await backend.peers.get(element.id));
                    replaceContent(element.dom.lastMessageSpan, status);
                    const rank = this.ranks.get(element.id);
                    element.dialogElement.titleRight.replaceChildren(...(rank ? [wrapParticipantRank(rank)] : []));
                }
            }),
            onSort: (element, idx) => {
                const willChangeLength = element.dom.listEl.parentElement !== this.list;
                positionElementByIndex(element.dom.listEl, this.list, idx);
                if (willChangeLength && this.onListLengthChange) {
                    this.onListLengthChange();
                }
            },
            onElementCreate: (base) => {
                const dialogElement = appDialogsManager.addDialogNew({
                    peerId: base.id,
                    container: false,
                    avatarSize: this.avatarSize,
                    autonomous: this.autonomous,
                    meAsSaved: false,
                    rippleEnabled: this.rippleEnabled,
                    wrapOptions: {
                        lazyLoadQueue: this.lazyLoadQueue,
                        middleware: this.middlewareHelper.get()
                    },
                    withStories: true
                });
                const rank = this.ranks.get(base.id);
                dialogElement.titleRight.replaceChildren(...[rank ? wrapParticipantRank(rank) : undefined].filter(Boolean));
                base.dom = dialogElement.dom;
                base.dialogElement = dialogElement;
                return base;
            },
            updateElementWith: fastRaf,
            updateListWith: async (callback) => {
                if (!Array.from(this.elements.values()).some((element) => element.id.isUser())) {
                    return callback(false);
                }
                if (!isInDOM(this.list)) {
                    return callback(false);
                }
                await getHeavyAnimationPromise();
                if (!isInDOM(this.list)) {
                    return callback(false);
                }
                callback(true);
            },
            middleware: options.middleware
        });
        this.ranks = new Map();
        this.avatarSize = 'abitbigger';
        this.rippleEnabled = true;
        this.autonomous = true;
        safeAssign(this, options);
        this.list = appDialogsManager.createChatList(this.createChatListOptions);
        let timeout;
        let destroyed = false;
        const doTimeout = () => {
            if(destroyed) {
                return;
            }
            timeout = window.setTimeout(() => {
                this.updateList((good) => {
                    if(good && !destroyed) {
                        doTimeout();
                    }
                });
            }, SortedUserList.SORT_INTERVAL);
        };
        doTimeout();
        options.middleware?.onClean?.(() => {
            destroyed = true;
            clearTimeout(timeout);
            timeout = undefined;
        });
    }
}
SortedUserList.SORT_INTERVAL = 30e3;
export default SortedUserList;
