import {ChatType} from '@components/chat/chatType';
import backend from '@backend';

export function shouldRenderGotoOriginalButton({savedFrom, chatType, peerId, myId, fwdFrom, isGroup = false} = {}) {
    if(!savedFrom || peerId === backend.constants.repliesPeerId) {
        return false;
    }
    if(chatType === ChatType.Pinned) {
        return true;
    }
    const isSavedContext = chatType === ChatType.Saved || (myId !== undefined && peerId === myId);
    if(isGroup || !isSavedContext) {
        return false;
    }
    return Boolean(fwdFrom?.saved_from_msg_id);
}

export function shouldRenderForwardButton(message, chatType, canForward, options = {}) {
    const isGroup = Boolean(options.isGroup);
    const hasSavedOriginal = Boolean(message?.fwd_from?.saved_from_msg_id);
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
