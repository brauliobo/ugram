var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { attachClickEvent } from '@helpers/dom/clickEvent';
import ControlsHover from '@helpers/dom/controlsHover';
import findUpClassName from '@helpers/dom/findUpClassName';
import safeAssign from '@helpers/object/safeAssign';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import rootScope from '@lib/rootScope';
import GroupCallParticipantVideoElement from '@components/groupCall/participantVideo';
export default class GroupCallParticipantsVideoElement extends ControlsHover {
    constructor(options) {
        super();
        safeAssign(this, options);
        const className = 'group-call-participants-video';
        const container = this.container = document.createElement('div');
        this.container.classList.add(className + '-container');
        options.appendTo.append(container);
        this.participantsElements = new Map();
        this.containers = new Map();
        const { listenerSetter } = this;
        listenerSetter.add(rootScope)('group_call_participant', ({ groupCallId, participant }) => {
            if (this.instance.id === groupCallId) {
                this.updateParticipant(participant);
            }
        });
        listenerSetter.add(this.instance)('pinned', (source) => {
            this.participantsElements.forEach((map) => {
                map.forEach((element) => {
                    this.setElementDisplay(element, source);
                });
            });
        });
        attachClickEvent(this.container, (e) => {
            const container = findUpClassName(e.target, 'group-call-participant-video-container');
            if (!container) {
                return;
            }
            const element = this.containers.get(container);
            if (this.instance.pinnedSource === element.source) {
                this.instance.unpinAll();
                return;
            }
            this.instance.pinSource(element.source);
        }, { listenerSetter });
        this.setInstance(this.instance);
        this.setup({
            element: container,
            listenerSetter: listenerSetter,
            showOnLeaveToClassName: 'group-call-buttons'
        });
    }
    shouldDisplayElement(element, pinnedSource) {
        return this.displayPinned ? !pinnedSource || element.source === pinnedSource : pinnedSource && element.source !== pinnedSource;
    }
    setElementDisplay(element, pinnedSource) {
        const shouldDisplay = this.shouldDisplayElement(element, pinnedSource);
        element.container.classList.toggle('video-hidden', !shouldDisplay);
        const isPinned = element.source === pinnedSource;
        element.setPinned(isPinned);
    }
    updateParticipant(participant) {
        const peerId = getPeerId(participant.peer);
        const types = ['video', 'presentation'];
        const hasAnyVideo = types.some((type) => !!participant[type]);
        let participantElements = this.participantsElements.get(peerId);
        if (!hasAnyVideo && !participantElements) {
            return;
        }
        if (!participantElements) {
            this.participantsElements.set(peerId, participantElements = new Map());
        }
        types.forEach((type) => {
            let element = participantElements.get(type);
            const participantVideo = participant[type];
            if (!!participantVideo === !!element) {
                if (element) {
                    element.updateParticipant(participant);
                }
                return;
            }
            if (participantVideo) {
                const result = this.instance.getVideoElementFromParticipantByType(participant, type);
                if (!result) {
                    return;
                }
                const { video, source } = result;
                element = new GroupCallParticipantVideoElement(this.managers, this.instance, source);
                this.containers.set(element.container, element);
                this.setElementDisplay(element, this.instance.pinnedSource);
                participantElements.set(type, element);
                element.setParticipant(participant, type, video);
                this.container.prepend(element.container);
            }
            else {
                participantElements.delete(type);
                element.container.remove();
                if (!participantElements.size) {
                    this.participantsElements.delete(peerId);
                    this.containers.delete(element.container);
                    element.destroy();
                }
            }
            this._onLengthChange();
        });
    }
    _onLengthChange() {
        const length = this.container.childElementCount;
        this.container.dataset.length = '' + length;
        this.container.dataset.layout = length <= 2 ? '1' : (length === 3 ? '3' : '4');
        this.onLengthChange && this.onLengthChange(length);
    }
    setInstance(instance) {
        return __awaiter(this, void 0, void 0, function* () {
            (yield instance.participants).forEach((participant) => {
                this.updateParticipant(participant);
            });
        });
    }
    destroy() {
        this.containers.forEach((element) => {
            element.destroy();
        });
    }
}
