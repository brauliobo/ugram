import backend from '@backend';

export default function createCommunityParticipantCandidatesLoader(options) {
    let query;
    let offset = {
        contacts: 0,
        recent: 0
    };
    return async(nextQuery, middleware) => {
        if (query !== nextQuery) {
            query = nextQuery;
            offset = {
                contacts: 0,
                recent: 0
            };
        }
        const result = await backend.communities.getParticipantCandidates(Object.assign({ communityId: options.communityId, query,
            offset, limit: options.limit }, (options.kind ? { kind: options.kind } : {})));
        if (!middleware()) {
            return;
        }
        offset = result.nextOffset;
        return {
            result: result.participantIds,
            isEnd: result.isEnd
        };
    };
}
