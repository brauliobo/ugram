import getPeerId from '@appManagers/utils/peers/getPeerId';
export default function getStarGiftMessageTextDetails(message, action, myId) {
    const fromId = !action.pFlags.prepaid_upgrade && action.from_id ?
        getPeerId(action.from_id) :
        message.fromId;
    const direction = message.peerId === myId && (!fromId || fromId === myId) ?
        'self' :
        message.pFlags.out || fromId === myId ? 'outgoing' : 'incoming';
    return { direction, fromId };
}
