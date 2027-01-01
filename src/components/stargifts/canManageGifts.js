
import backend from '@backend';
import {ChatRight} from '@backend/model';
export async function getCanManagePeerGifts(peerId) {
    
        if (peerId === backend.session.peekMyId())
            return true;
        return peerId.isAnyChat() && backend.peers.get(peerId).then((chat) => backend.model.peer.hasRights(chat, ChatRight.POST_MESSAGES));
    
}
