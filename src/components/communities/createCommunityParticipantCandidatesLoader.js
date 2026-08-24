var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
export default function createCommunityParticipantCandidatesLoader(options) {
    let query;
    let offset = {
        contacts: 0,
        recent: 0
    };
    return (nextQuery, middleware) => __awaiter(this, void 0, void 0, function* () {
        if (query !== nextQuery) {
            query = nextQuery;
            offset = {
                contacts: 0,
                recent: 0
            };
        }
        const result = yield options.manager.getParticipantCandidates(Object.assign({ communityId: options.communityId, query,
            offset, limit: options.limit }, (options.kind ? { kind: options.kind } : {})));
        if (!middleware()) {
            return;
        }
        offset = result.nextOffset;
        return {
            result: result.participantIds,
            isEnd: result.isEnd
        };
    });
}
