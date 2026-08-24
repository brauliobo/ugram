import { isRestricted, isSensitive } from '@helpers/restrictions';
export default function isMessageRestricted(message) {
    return !!(message.restriction_reason && isRestricted(message.restriction_reason));
}
export function isMessageSensitive(message) {
    return (message._ === 'message' && message.restriction_reason != null && isSensitive(message.restriction_reason));
}
