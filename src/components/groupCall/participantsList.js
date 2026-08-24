var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import positionElementByIndex from '@helpers/dom/positionElementByIndex';
import replaceContent from '@helpers/dom/replaceContent';
import { fastRaf } from '@helpers/schedulers';
import SortedList from '@helpers/sortedList';
import appDialogsManager from '@lib/appDialogsManager';
import { getGroupCallParticipantMutedState } from '.';
import GroupCallParticipantMutedIcon from '@components/groupCall/participantMutedIcon';
import GroupCallParticipantStatusElement from '@components/groupCall/participantStatus';
import { getMiddleware } from '@helpers/middleware';
export default class GroupCallParticipantsList extends SortedList {
    constructor(instance) {
        super({
            getIndex: (element) => __awaiter(this, void 0, void 0, function* () { return (yield this.instance.getParticipantByPeerId(element.id)).date; }),
            onDelete: (element) => {
                element.dom.listEl.remove();
                this.onElementDestroy(element);
            },
            onUpdate: (element) => __awaiter(this, void 0, void 0, function* () {
                const participant = yield this.instance.getParticipantByPeerId(element.id);
                const state = getGroupCallParticipantMutedState(participant);
                element.mutedIcon.setState(state);
                element.status.setState(state, participant);
            }),
            onSort: (element, idx) => {
                positionElementByIndex(element.dom.listEl, this.list, idx);
            },
            onElementCreate: (base) => {
                const middlewareHelper = getMiddleware();
                const { dom } = appDialogsManager.addDialogNew({
                    peerId: base.id,
                    container: false,
                    avatarSize: this.avatarSize,
                    autonomous: this.autonomous,
                    meAsSaved: false,
                    rippleEnabled: this.rippleEnabled,
                    wrapOptions: {
                        lazyLoadQueue: this.lazyLoadQueue,
                        middleware: middlewareHelper.get()
                    }
                });
                const className = 'group-call-participant';
                dom.listEl.classList.add(className);
                const mutedIcon = new GroupCallParticipantMutedIcon(true);
                const status = new GroupCallParticipantStatusElement(['presentation', 'video']);
                replaceContent(dom.lastMessageSpan, status.container);
                dom.listEl.append(mutedIcon.container);
                base.mutedIcon = mutedIcon;
                base.status = status;
                base.middlewareHelper = middlewareHelper;
                /* instance.getParticipantByPeerId(base.id).then((participant) => {
                  const mutedState = getGroupCallParticipantMutedState(participant);
        
                  mutedIcon.setState(mutedState);
                  status.setState(mutedState, participant);
                }); */
                base.dom = dom;
                return base;
            },
            updateElementWith: fastRaf
        });
        this.instance = instance;
        this.avatarSize = 'abitbigger';
        this.rippleEnabled = true;
        this.autonomous = true;
        this.createChatListOptions = { /* new: true,  */ dialogSize: 72 };
        this.list = appDialogsManager.createChatList(this.createChatListOptions);
    }
    destroy() {
        super.clear();
        this.elements.forEach((element) => {
            this.onElementDestroy(element);
        });
    }
    onElementDestroy(element) {
        element.mutedIcon.destroy();
        element.middlewareHelper.destroy();
    }
}
