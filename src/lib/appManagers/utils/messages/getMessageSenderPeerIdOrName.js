import getFwdFromName from '@appManagers/utils/messages/getFwdFromName';
export default function getMessageSenderPeerIdOrName(message) {
    if (message.fromId) {
        return {
            peerId: message.fromId
        };
    }
    else {
        return {
            fromName: getFwdFromName(message.fwd_from)
        };
    }
}
