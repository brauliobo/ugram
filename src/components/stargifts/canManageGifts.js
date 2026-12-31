
import rootScope from '@lib/rootScope';
import backend from '@backend';
export async function getCanManagePeerGifts(peerId) {
    
        if (peerId === rootScope.myId)
            return true;
        return peerId.isAnyChat() && backend.chats.hasRights(peerId.toChatId(), 'post_messages');
    
}
