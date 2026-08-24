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
    var _a;
    const action = getCallAction(message);
    if (!action)
        return;
    if (((_a = action.reason) === null || _a === void 0 ? void 0 : _a._) === 'phoneCallDiscardReasonMissed')
        return 'Missed';
    return 'out' in message.pFlags && message.pFlags.out ? 'Outgoing' : 'Incoming';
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
export function getCallDateText(message) {
    if (!('date' in message))
        return '';
    return formatDateAccordingToTodayNew(new Date(message.date * 1000)).textContent || '';
}
export function getCallDurationText(message) {
    var _a;
    const duration = (_a = getCallAction(message)) === null || _a === void 0 ? void 0 : _a.duration;
    return duration ? `${duration}s` : '';
}
export function getCallPresentation(message) {
    const status = getCallStatus(message) || '';
    return {
        icon: getCallIcon(message),
        status,
        statusClass: status.toLowerCase(),
        duration: getCallDurationText(message),
        date: getCallDateText(message)
    };
}
