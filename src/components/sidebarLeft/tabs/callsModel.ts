import type {Message, MessageAction} from '@layer';
import getPeerId from '@appManagers/utils/peers/getPeerId';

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
