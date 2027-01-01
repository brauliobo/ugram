import backend from '@backend';
import {ChatRight} from '@backend/model';

export function getPeerDialogType(peer, peerId, threadId) {
  const myId = backend.session.peekMyId();
  if(myId === peerId && threadId) {
    return 'saved_dialog';
  }
  if(backend.model.peer.isCommunity(peer)) {
    return 'community';
  }
  if(backend.model.peer.isMonoforum(peer)) {
    return threadId ? 'monoforum_thread' : 'monoforum';
  }
  if(backend.model.peer.isBotForumView(peer) && threadId) {
    return 'botforum_thread';
  }
  if(backend.model.peer.isMegagroup(peer)) {
    return 'megagroup';
  }
  if(backend.model.peer.isChannel(peer)) {
    return 'channel';
  }
  if(!peerId.isUser()) {
    return 'group';
  }
  return peerId === myId ? 'saved' : 'chat';
}

export async function getPeerDeleteButtonText(peerId) {
  const peer = await backend.peers.get(peerId);
  switch(getPeerDialogType(peer, peerId)) {
    case 'channel':
      return backend.model.peer.hasRights(peer, ChatRight.DELETE_CHAT) ? 'ChannelDelete' : 'ChatList.Context.LeaveChannel';
    case 'megagroup':
    case 'group':
      return backend.model.peer.hasRights(peer, ChatRight.DELETE_CHAT) ? 'DeleteMega' : 'ChatList.Context.LeaveGroup';
    case 'monoforum':
      return 'ChatList.Context.LeaveMonoforum';
    default:
      return 'ChatList.Context.DeleteChat';
  }
}
