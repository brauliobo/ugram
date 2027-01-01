import MovablePanel from '@helpers/movablePanel';
import PopupElement from '@components/popups';
import {mountVueRegion} from '@/vue';
import GroupCallPopup from '@/vue/call/GroupCallPopup.vue';
import showCallSettingsPopup from '@components/call/settingsPopup';
import groupCallsController from '@lib/calls/groupCallsController';
import {
  GROUP_CALL_MICROPHONE_BUTTON_STATE,
  GROUP_CALL_PARTICIPANT_MUTED_STATE,
  getGroupCallMicrophoneButtonState,
  getGroupCallParticipantMutedState
} from '@components/groupCall/model';
import '@components/groupCall/groupCall.scss';
import '@components/groupCall/conferenceCall.scss';
import backend from '@backend';
import {ChatRight} from '@backend/model';

export {
  GROUP_CALL_MICROPHONE_BUTTON_STATE,
  GROUP_CALL_PARTICIPANT_MUTED_STATE,
  getGroupCallMicrophoneButtonState,
  getGroupCallParticipantMutedState
};

const MIN_WIDTH = 400;
const MIN_HEIGHT = 480;
let previousState = {width: 420, height: 640};

export default class PopupGroupCall extends PopupElement {
  constructor() {
    super('popup-group-call', {
      body: true,
      closable: true,
      withoutOverlay: true
    });
    this.instance = groupCallsController.groupCall;
    this.container.classList.add('group-call', 'night');
    this.body.classList.add('group-call-native-body');
    const host = document.createElement('div');
    host.dataset.vueMountOwner = 'group-call-popup';
    this.body.append(host);
    this.mountHandle = mountVueRegion({
      component: GroupCallPopup,
      props: {
        instance: this.instance,
        middleware: this.middlewareHelper.get(),
        onClose: () => this.hide(),
        onLeave: () => this.leave(),
        onOpenSettings: () => this.openSettings()
      },
      target: host
    });
    this.movablePanel = new MovablePanel({
      listenerSetter: this.listenerSetter,
      movableOptions: {
        element: this.element,
        minHeight: MIN_HEIGHT,
        minWidth: MIN_WIDTH
      },
      previousState
    });
    this.addEventListener('close', () => {
      previousState = this.movablePanel.state;
      this.movablePanel.destroy();
      this.mountHandle.unmount();
      host.remove();
    });
  }

  async openSettings() {
    const canManage = backend.model.peer.hasRights(await backend.peers.get(this.instance.chatId.toPeerId(true)), ChatRight.MANAGE_CALL);
    showCallSettingsPopup({canManage, instance: this.instance, mode: 'group'});
  }

  async leave() {
    const canManage = backend.model.peer.hasRights(await backend.peers.get(this.instance.chatId.toPeerId(true)), ChatRight.MANAGE_CALL);
    if(!canManage) {
      this.instance.hangUp(false);
      return;
    }
    const {default: confirmationPopup} = await import('@components/confirmationPopup');
    try {
      const discard = await confirmationPopup({
        button: {isDanger: true, langKey: 'VoiceChat.End.OK'},
        checkbox: {text: 'VoiceChat.End.Third'},
        className: 'popup-end-video-chat',
        descriptionLangKey: 'VoiceChat.End.Text',
        titleLangKey: 'VoiceChat.End.Title'
      });
      this.instance.hangUp(!!discard);
    }
    catch(_) {}
  }

  getContainer() {
    return this.container;
  }
}
