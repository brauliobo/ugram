import isObject from '@helpers/object/isObject';
import { NULL_PEER_ID } from '@appManagers/constants';
export default function getPeerId(peerId) {
    if (peerId !== undefined && (peerId.isPeerId ? peerId.isPeerId() : false))
        return peerId;
    // if(typeof(peerId) === 'string' && /^[uc]/.test(peerId)) return peerId as PeerId;
    // if(typeof(peerId) === 'number') return peerId;
    else if (isObject(peerId)) {
        const userId = peerId.user_id;
        if (userId !== undefined) {
            return userId.toPeerId(false);
        }
        const chatId = peerId.channel_id || peerId.chat_id;
        if (chatId !== undefined) {
            return chatId.toPeerId(true);
        }
        return NULL_PEER_ID; // maybe it is an inputPeerSelf
        // } else if(!peerId) return 'u0';
    }
    else if (!peerId)
        return NULL_PEER_ID;
    const isUser = peerId.charAt(0) === 'u';
    const peerParams = peerId.substr(1).split('_');
    return isUser ? peerParams[0].toPeerId() : (peerParams[0] || '').toPeerId(true);
}
