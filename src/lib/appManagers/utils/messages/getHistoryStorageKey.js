import getSearchType from '@appManagers/utils/messages/getSearchType';
export default function getHistoryStorageKey(options) {
    const { type, peerId, threadId, monoforumThreadId } = options;
    const filter = getSearchStorageFilterKey(options);
    return [type, peerId, filter, threadId, monoforumThreadId].filter(Boolean).join('_');
}
export function getSearchStorageFilterKey({ inputFilter, savedReaction, query, hashtagType, communityId }) {
    let reactionsPart;
    if (savedReaction) {
        const part = savedReaction.map((reaction) => {
            return reaction.document_id || reaction.emoticon;
        }).join(',');
        reactionsPart = `tag-${part}`;
        inputFilter !== null && inputFilter !== void 0 ? inputFilter : (inputFilter = { _: 'inputMessagesFilterEmpty' });
    }
    const filter = inputFilter === null || inputFilter === void 0 ? void 0 : inputFilter._;
    const communityPart = communityId ? `community-${communityId}` : undefined;
    return [filter, hashtagType !== 'this' && hashtagType, query, reactionsPart, communityPart].filter(Boolean).join('_');
}
export function getHistoryStorageType(options) {
    return getSearchType(options) ? 'search' : (options.threadId ? 'replies' : 'history');
}
