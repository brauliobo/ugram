import { ChatType } from '@components/chat/chatType';
export function shouldRenderForwardButton(message, chatType, canForward) {
    var _a;
    return message._ === 'message' &&
        !message.pFlags.sponsored &&
        !((_a = message.fwd_from) === null || _a === void 0 ? void 0 : _a.saved_from_msg_id) &&
        chatType !== ChatType.Pinned &&
        chatType !== ChatType.Scheduled &&
        canForward;
}
