import getPeerId from '@appManagers/utils/peers/getPeerId';
import { formatDateAccordingToTodayNew } from '@helpers/date';
export function getCallAction(message) {
    var _a;
    if (message._ !== 'messageService' || ((_a = message.action) === null || _a === void 0 ? void 0 : _a._) !== 'messageActionPhoneCall')
        return;
    return message.action;
}
export function getCallPeerId(message) {
    return getPeerId(message.peer_id);
}
export function getCallStatus(message) {
    const action = getCallAction(message);
    if (!action)
        return;
    if ('out' in message.pFlags && message.pFlags.out)
        return 'Outgoing';
    if (action.reason?._ === 'phoneCallDiscardReasonMissed' || action.reason?._ === 'phoneCallDiscardReasonBusy')
        return 'Missed';
    return 'Incoming';
}
export function getCallStatusClass(message) {
    var _a;
    return (_a = getCallStatus(message)) === null || _a === void 0 ? void 0 : _a.toLowerCase();
}
export function canRedialCall(message) {
    return getCallPeerId(message).isUser();
}
export function startCallForPeer(peerId, startCall) {
    if (peerId.isUser()) {
        startCall(peerId.toUserId());
    }
}
export function getCallIcon(message) {
    var _a;
    return ((_a = getCallAction(message)) === null || _a === void 0 ? void 0 : _a.pFlags.video) ? 'videocamera' : 'phone';
}
export function getCallStatusIcon(message) {
    return getCallStatus(message) === 'Outgoing' ? 'arrow_next' : 'arrow_prev';
}
export function getCallDateText(message) {
    if (!('date' in message))
        return '';
    return formatDateAccordingToTodayNew(new Date(message.date * 1000)).textContent || '';
}
export function getCallDateTime(message) {
    return 'date' in message ? new Date(message.date * 1000).toISOString() : '';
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
