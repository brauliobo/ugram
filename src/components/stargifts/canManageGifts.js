
import rootScope from '@lib/rootScope';
export async function getCanManagePeerGifts(peerId) {
    
        if (peerId === rootScope.myId)
            return true;
        return peerId.isAnyChat() && rootScope.managers.appChatsManager.hasRights(peerId.toChatId(), 'post_messages');
    
}
