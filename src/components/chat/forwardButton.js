import { ChatType } from '@components/chat/chatType';
export function shouldRenderForwardButton(message, chatType, canForward) {
    const pFlags = message?.pFlags || {};
    return message?._ === 'message' &&
        !pFlags.sponsored &&
        !message.fwd_from?.saved_from_msg_id &&
        chatType !== ChatType.Pinned &&
        chatType !== ChatType.Scheduled &&
        canForward;
}
