import { MESSAGE_ID_OFFSET } from '@appManagers/constants';
export default function isLegacyMessageId(messageId) {
    return typeof (messageId) === 'number' && messageId < MESSAGE_ID_OFFSET;
}
