
import backend from '@backend';
import {ChatRight} from '@backend/model';
export async function getCanManagePeerGifts(peerId) {
    
        if (peerId === backend.session.peekMyId())
            return true;
        return peerId.isAnyChat() && backend.chats.hasRights(peerId.toChatId(), ChatRight.POST_MESSAGES);
    
}
