import { VERIFICATION_CODES_BOT_ID } from '@appManagers/constants';
import { wrapSlowModeLeftDuration } from '@components/wrappers/wrapDuration';
import { formatFullSentTimeRaw, formatTime } from '@helpers/date';
import eachSecond from '@helpers/eachSecond';
import backend from '@backend';
import {MediaKind} from '@backend/model';
export function isMessageForVerificationBot(message) {
    const isCorrectPeer = message.fromId === VERIFICATION_CODES_BOT_ID || backend.model.peer.peerId(message.peer_id) === VERIFICATION_CODES_BOT_ID;
    return isCorrectPeer && backend.model.message.isRegular(message);
}
export function isVerificationBot(peerId) {
    return peerId === VERIFICATION_CODES_BOT_ID;
}
// * a guest-chat message (a guest bot's reply routed into this chat) carries guestchat_via_from —
// * the visitor (the user who invoked the bot); message.fromId stays the bot itself
export function isGuestChatMessage(message) {
    return backend.model.message.isRegular(message) && !!message.guestchat_via_from;
}
export function getGuestChatViaFromId(message) {
    return backend.model.message.isRegular(message) && message.guestchat_via_from ? backend.model.peer.peerId(message.guestchat_via_from) : undefined;
}
export function getMid(message) {
    if (backend.model.participant.isAdminLogEvent(message))
        return +message.id;
    return message.mid;
}
export function isMessage(message) {
    return backend.model.message.isRegular(message) || backend.model.message.isService(message);
}
export function makeTime(date, includeDate) {
    return includeDate ? formatFullSentTimeRaw(date.getTime() / 1000 | 0, { combined: true }).dateEl : formatTime(date);
}
;
export function generateTail(asSpan) {
    if (asSpan) {
        const span = document.createElement('span');
        span.classList.add('bubble-tail');
        return span;
    }
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttributeNS(null, 'viewBox', '0 0 11 20');
    svg.setAttributeNS(null, 'width', '11');
    svg.setAttributeNS(null, 'height', '20');
    svg.classList.add('bubble-tail');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttributeNS(null, 'href', '#message-tail-filled');
    // use.classList.add('bubble-tail-use');
    svg.append(use);
    return svg;
}
export function linkColor(el) {
    if (typeof el === 'string') {
        const span = document.createElement('span');
        span.textContent = el;
        span.classList.add('link-color');
        return span;
    }
    if (el instanceof HTMLElement)
        el.classList.add('link-color');
    return el;
}
const allowedDocumentTypesAsGroup = ['audio', 'photo', 'pdf'];
const documentAsMediaTypes = ['gif', 'video'];
export const canUploadAsWhenEditing = ({ asWhat, message }) => {
    if (!message || !message.media)
        return true;
    const isGrouped = !!message.grouped_id;
    if (!isGrouped)
        return true;
    const currentMediaType = getMediaTypeForMessage(message);
    return currentMediaType === asWhat;
};
export const getMediaTypeForMessage = (message) => {
    if (!message || !message.media)
        return null;
    const mediaKind = backend.model.media.kind(message.media);
    if (mediaKind === MediaKind.DOCUMENT) {
        if (!backend.model.media.isDocument(message.media.document))
            return null;
        if (documentAsMediaTypes.includes(message.media.document.type))
            return 'media';
        if (message.media.document.type && !allowedDocumentTypesAsGroup.includes(message.media.document.type))
            return null;
        return 'document';
    }
    if (mediaKind === MediaKind.PHOTO) {
        return 'media';
    }
    return null;
};
export function slowModeTimer(getLeftDuration) {
    const s = document.createElement('span');
    const dispose = eachSecond(() => {
        const leftDuration = getLeftDuration();
        s.replaceChildren(wrapSlowModeLeftDuration(leftDuration));
        if (!leftDuration) {
            close();
        }
    }, true);
    return { element: s, dispose };
}
