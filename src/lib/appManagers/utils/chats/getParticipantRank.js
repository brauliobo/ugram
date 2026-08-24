export default function getParticipantRank(participant) {
    return participant.rank ||
        (participant._ === 'channelParticipantAdmin' || participant._ === 'chatParticipantAdmin' ? 2 :
            (participant._ === 'chatParticipantCreator' || participant._ === 'channelParticipantCreator' ? 1 : undefined));
}
