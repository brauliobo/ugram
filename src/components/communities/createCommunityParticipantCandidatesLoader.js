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
        const params = Object.assign({ communityId: options.communityId, query,
            offset, limit: options.limit }, (options.kind ? { kind: options.kind } : {}));
        if(typeof options.load !== 'function') {
            throw new Error('communities.getParticipantCandidates is not yet in the backend contract');
        }
        const result = await options.load(params);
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
