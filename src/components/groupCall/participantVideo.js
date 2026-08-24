import { i18n } from '@lib/langPack';
import PeerTitle from '@components/peerTitle';
import { getGroupCallParticipantMutedState } from '.';
import GroupCallParticipantMutedIcon from '@components/groupCall/participantMutedIcon';
import GroupCallParticipantStatusElement from '@components/groupCall/participantStatus';
import callVideoCanvasBlur from '@components/call/videoCanvasBlur';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import safePlay from '@helpers/dom/safePlay';
import Icon from '@components/icon';
const className = 'group-call-participant-video';
export default class GroupCallParticipantVideoElement {
    constructor(managers, instance, source) {
        this.managers = managers;
        this.instance = instance;
        this.source = source;
        this.container = document.createElement('div');
        this.container.classList.add(className + '-container');
        this.info = document.createElement('div');
        this.info.classList.add(className + '-info');
        this.left = document.createElement('div');
        this.left.classList.add(className + '-info-left');
        this.right = document.createElement('div');
        this.right.classList.add(className + '-info-right');
        this.info.append(this.left, this.right);
        this.container.append(this.info);
    }
    setPinned(value) {
        if (!value) {
            if (this.header) {
                this.header.remove();
                this.header = undefined;
            }
            return;
        }
        else if (this.header) {
            return;
        }
        // if(!this.header) {
        this.header = document.createElement('div');
        this.header.classList.add(className + '-header');
        const icon = Icon('pin', 'group-call-pin-icon');
        this.header.append(icon);
        this.container.append(this.header);
        // }
        // this.container.classList.toggle('is-pinned', value);
    }
    setParticipant(participant, type, video) {
        let peerTitleElement;
        if (participant.pFlags.self) {
            peerTitleElement = i18n('VoiceChat.Status.You');
            peerTitleElement.classList.add('peer-title');
        }
        else {
            this.peerTitle = new PeerTitle({
                peerId: getPeerId(participant.peer)
            });
            peerTitleElement = this.peerTitle.element;
        }
        this.groupCallParticipantMutedIcon = new GroupCallParticipantMutedIcon(false);
        this.groupCallParticipantStatus = new GroupCallParticipantStatusElement([type]);
        this.left.append(peerTitleElement, this.groupCallParticipantStatus.container);
        this.right.append(this.groupCallParticipantMutedIcon.container);
        video.classList.add(className, 'call-video');
        if (video.paused) {
            safePlay(video);
        }
        const canvas = callVideoCanvasBlur(video);
        canvas.classList.add(className + '-blur');
        this.container.prepend(canvas, video);
        this.updateParticipant(participant);
    }
    updateParticipant(participant) {
        const state = getGroupCallParticipantMutedState(participant);
        this.groupCallParticipantMutedIcon.setState(state);
        this.groupCallParticipantStatus.setState(state, participant);
    }
    destroy() {
        this.groupCallParticipantMutedIcon.destroy();
    }
}
