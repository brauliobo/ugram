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
class SortedUserList extends SortedList {
    constructor(options) {
        super({
            getIndex: options.getIndex || ((element) => element.id.isAnyChat() ? 0 : this.managers.appUsersManager.getUserStatusForSort(element.id)),
            onDelete: (element) => {
                var _a;
                element.dialogElement.remove();
                (_a = this.onListLengthChange) === null || _a === void 0 ? void 0 : _a.call(this);
            },
            onUpdate: options.onUpdate || ((element) => __awaiter(this, void 0, void 0, function* () {
                if (element.id.isAnyChat()) {
                    const status = yield getChatMembersString(element.id.toChatId(), this.managers);
                    replaceContent(element.dom.lastMessageSpan, status);
                }
                else {
                    const status = getUserStatusString(yield this.managers.appUsersManager.getUser(element.id));
                    replaceContent(element.dom.lastMessageSpan, status);
                    const rank = this.ranks.get(element.id);
                    element.dialogElement.titleRight.replaceChildren(...(rank ? [wrapParticipantRank(rank)] : []));
                }
            })),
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
            updateListWith: (callback) => __awaiter(this, void 0, void 0, function* () {
                if (!Array.from(this.elements.values()).some((element) => element.id.isUser())) {
                    return callback(false);
                }
                if (!isInDOM(this.list)) {
                    return callback(false);
                }
                yield getHeavyAnimationPromise();
                if (!isInDOM(this.list)) {
                    return callback(false);
                }
                callback(true);
            }),
            middleware: options.middleware
        });
        this.ranks = new Map();
        this.avatarSize = 'abitbigger';
        this.rippleEnabled = true;
        this.autonomous = true;
        safeAssign(this, options);
        this.list = appDialogsManager.createChatList(this.createChatListOptions);
        let timeout;
        const doTimeout = () => {
            timeout = window.setTimeout(() => {
                this.updateList((good) => {
                    if (good) {
                        doTimeout();
                    }
                });
            }, SortedUserList.SORT_INTERVAL);
        };
        doTimeout();
    }
}
SortedUserList.SORT_INTERVAL = 30e3;
export default SortedUserList;
