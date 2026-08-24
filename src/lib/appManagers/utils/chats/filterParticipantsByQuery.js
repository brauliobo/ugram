import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
export default function filterParticipantsByQuery(participants, query, managers) {
    const index = managers.appUsersManager.createSearchIndex();
    participants.forEach((participant) => {
        const peerId = getParticipantPeerId(participant);
        index.indexObject(peerId, managers.appPeersManager.getPeerSearchText(peerId));
    });
    const found = index.search(query);
    return participants.filter((participant) => {
        return found.has(getParticipantPeerId(participant));
    });
}
