
import backend from '@backend';
export async function getCanManagePeerGifts(peerId) {
    
        if (peerId === backend.session.peekMyId())
            return true;
        return peerId.isAnyChat() && backend.chats.hasRights(peerId.toChatId(), 'post_messages');
    
}
