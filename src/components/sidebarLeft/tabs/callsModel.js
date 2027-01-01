import {formatDateAccordingToTodayNew} from '@helpers/date';
import backend from '@backend';
import {CallDiscardReason, MessageActionKind} from '@backend/model';

export function getCallAction(message) {
  if(!backend.model.message.isService(message) || backend.model.message.actionKind(message.action) !== MessageActionKind.PHONE_CALL)
    return;
  return message.action;
}

export function getCallPeerId(message) {
  return backend.model.message.peerId(message);
}

export function getCallStatus(message) {
  const action = getCallAction(message);
  if(!action)
    return;
  if(backend.model.message.isOut(message))
    return 'Outgoing';
  const reason = backend.model.call.discardReason(action.reason);
  if(reason === CallDiscardReason.MISSED || reason === CallDiscardReason.BUSY)
    return 'Missed';
  return 'Incoming';
}

export function getCallStatusClass(message) {
  return getCallStatus(message)?.toLowerCase();
}

export function canRedialCall(message) {
  return getCallPeerId(message).isUser();
}

export function startCallForPeer(peerId, startCall) {
  if(peerId.isUser()) {
    startCall(peerId.toUserId());
  }
}

export function getCallIcon(message) {
  return backend.model.message.isActionVideo(getCallAction(message)) ? 'videocamera' : 'phone';
}
export function getCallStatusIcon(message) {
    return getCallStatus(message) === 'Outgoing' ? 'arrow_next' : 'arrow_prev';
}
export function getCallDateText(message) {
    const date = backend.model.message.date(message);
    if(date === undefined)
        return '';
    return formatDateAccordingToTodayNew(new Date(date * 1000)).textContent || '';
}
export function getCallDateTime(message) {
    const date = backend.model.message.date(message);
    return date !== undefined ? new Date(date * 1000).toISOString() : '';
}
export function getCallDurationText(message) {
    const duration = getCallAction(message)?.duration;
    if (!duration)
        return '';
    const minutes = Math.floor(duration / 60);
    const seconds = duration % 60;
    return [minutes && `${minutes} min`, seconds && `${seconds} sec`].filter(Boolean).join(' ');
}
export function getCallPresentation(message) {
    const status = getCallStatus(message) || '';
    return {
        icon: getCallIcon(message),
        statusIcon: getCallStatusIcon(message),
        status,
        statusClass: status.toLowerCase(),
        duration: getCallDurationText(message),
        date: getCallDateText(message),
        dateTime: getCallDateTime(message)
    };
}
