import type {Message, MessageAction} from '@layer';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {formatDateAccordingToTodayNew} from '@helpers/date';

export type CallMessage = Extract<Message, {_: 'messageService'}>;

export function getCallAction(message: Message): MessageAction.messageActionPhoneCall | undefined {
  if(message._ !== 'messageService' || message.action?._ !== 'messageActionPhoneCall') return;
  return message.action;
}

export function getCallPeerId(message: Message) {
  return getPeerId(message.peer_id);
}

export function getCallStatus(message: Message) {
  const action = getCallAction(message);
  if(!action) return;
  if(action.reason?._ === 'phoneCallDiscardReasonMissed') return 'Missed';
  return 'out' in message.pFlags && message.pFlags.out ? 'Outgoing' : 'Incoming';
}

export function getCallStatusClass(message: Message) {
  return getCallStatus(message)?.toLowerCase();
}

export function canRedialCall(message: Message) {
  return getCallPeerId(message).isUser();
}

export function startCallForPeer(peerId: PeerId, startCall: (userId: UserId) => void) {
  if(peerId.isUser()) {
    startCall(peerId.toUserId());
  }
}

export function getCallIcon(message: Message): Icon {
  return getCallAction(message)?.pFlags.video ? 'videocamera' : 'phone';
}

export function getCallDateText(message: Message) {
  if(!('date' in message)) return '';
  return formatDateAccordingToTodayNew(new Date(message.date * 1000)).textContent || '';
}

export function getCallDurationText(message: Message) {
  const duration = getCallAction(message)?.duration;
  return duration ? `${duration}s` : '';
}

export function getCallPresentation(message: Message) {
  const status = getCallStatus(message) || '';
  return {
    icon: getCallIcon(message),
    status,
    statusClass: status.toLowerCase(),
    duration: getCallDurationText(message),
    date: getCallDateText(message)
  };
}
