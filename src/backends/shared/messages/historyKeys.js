import getSearchType from './getSearchType';

export function historyKey({type, peerId, threadId, monoforumThreadId}, filter) {
  return [type, peerId, filter, threadId, monoforumThreadId].filter(Boolean).join('_');
}

export function searchKey({query, hashtagType, communityId}, filter, reactions) {
  const tags = reactions && `tag-${reactions.join(',')}`;
  const community = communityId && `community-${communityId}`;
  return [filter, hashtagType !== 'this' && hashtagType, query, tags, community].filter(Boolean).join('_');
}

export function getHistoryStorageType(options) {
  return getSearchType(options) ? 'search' : (options.threadId ? 'replies' : 'history');
}
