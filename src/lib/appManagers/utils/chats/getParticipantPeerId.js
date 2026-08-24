import getPeerId from '@appManagers/utils/peers/getPeerId';
export default function getParticipantPeerId(participant) {
    var _a;
    if (typeof (participant) !== 'object') {
        return participant;
    }
    const peerId = participant.peer ?
        getPeerId(participant.peer) :
        (_a = participant.user_id) === null || _a === void 0 ? void 0 : _a.toPeerId();
    return peerId;
}
