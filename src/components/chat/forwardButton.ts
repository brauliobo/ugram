import type {Message} from '@layer';
import {ChatType} from '@components/chat/chatType';

export function shouldRenderForwardButton(
  message: Message.message | Message.messageService,
  chatType: ChatType,
  canForward: boolean
) {
  return message._ === 'message' &&
    !message.pFlags.sponsored &&
    !message.fwd_from?.saved_from_msg_id &&
    chatType !== ChatType.Pinned &&
    chatType !== ChatType.Scheduled &&
    canForward;
}
