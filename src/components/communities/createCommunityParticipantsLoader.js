var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
export const COMMUNITY_PARTICIPANTS_PAGE_SIZE = 50;
export default function createCommunityParticipantsLoader(options) {
    var _a;
    let query;
    let offset = 0;
    const limit = (_a = options.limit) !== null && _a !== void 0 ? _a : COMMUNITY_PARTICIPANTS_PAGE_SIZE;
    return (nextQuery, middleware) => __awaiter(this, void 0, void 0, function* () {
        if (query !== nextQuery) {
            query = nextQuery;
            offset = 0;
        }
        const result = yield options.manager.getChannelParticipants({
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
    });
}
