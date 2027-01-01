import {MESSAGE_ID_OFFSET} from '@appManagers/constants';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import isEphemeralMessageId from '@appManagers/utils/messageId/isEphemeralMessageId';

export default function generateMessageId(messageId, channelId) {
  if(!channelId || !Number.isInteger(messageId) || messageId <= 0 || isEphemeralMessageId(messageId)) return messageId;
  return MESSAGE_ID_OFFSET + getServerMessageId(messageId);
}
