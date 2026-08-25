import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
export const COMMUNITY_PARTICIPANTS_PAGE_SIZE = 50;
export default function createCommunityParticipantsLoader(options) {
    var _a;
    let query;
    let offset = 0;
    const limit = (_a = options.limit) !== null && _a !== void 0 ? _a : COMMUNITY_PARTICIPANTS_PAGE_SIZE;
    return async(nextQuery, middleware) => {
        if (query !== nextQuery) {
            query = nextQuery;
            offset = 0;
        }
        const result = await options.manager.getChannelParticipants({
            id: options.communityId,
            filter: options.filter(query),
            offset,
            limit
        });
        if (!middleware()) {
            return;
        }
        const participantIds = result.participants.map((participant) => {
            const participantId = getParticipantPeerId(participant);
            options.onParticipant(participantId, participant);
            return participantId;
        });
        offset += result.participants.length;
        return {
            result: participantIds,
            isEnd: offset >= result.count || result.participants.length < limit
        };
    };
}
