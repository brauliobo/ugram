import { REPLIES_PEER_ID } from '@appManagers/constants';
export default function canSendToUser(user) {
    return !!(user && !user.pFlags.deleted && user.id.toPeerId() !== REPLIES_PEER_ID);
}
