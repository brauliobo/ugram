import {ChatType} from '@components/chat/chatType';
import backend from '@backend';
import {SpecialPeerKind} from '@backend/model';

export function shouldRenderGotoOriginalButton({savedFrom, chatType, peerId, myId, fwdFrom, isGroup = false} = {}) {
    if(!savedFrom || backend.model.peer.specialKind(peerId) === SpecialPeerKind.REPLIES) {
        return false;
    }
    if(chatType === ChatType.Pinned) {
        return true;
    }
    const isSavedContext = chatType === ChatType.Saved || (myId !== undefined && peerId === myId);
    if(isGroup || !isSavedContext) {
        return false;
    }
    const savedMessageId = fwdFrom && 'savedMessageId' in fwdFrom ?
        fwdFrom.savedMessageId :
        backend.model.message.forwardInfo(fwdFrom)?.savedMessageId;
    return Boolean(savedMessageId);
}

export function shouldRenderForwardButton(message, chatType, canForward, options = {}) {
    const isGroup = Boolean(options.isGroup);
    const hasSavedOriginal = Boolean(backend.model.message.forwardInfo(message)?.savedMessageId);
    const isSavedContext = options.isSavedMessages !== undefined ?
        Boolean(options.isSavedMessages) :
        (chatType === ChatType.Saved || !isGroup);
    const suppressForSavedOriginal = hasSavedOriginal && !isGroup && isSavedContext;
    return backend.model.message.isRegular(message) &&
        !backend.model.message.isSponsored(message) &&
        !suppressForSavedOriginal &&
        chatType !== ChatType.Pinned &&
        chatType !== ChatType.Scheduled &&
        canForward;
}
