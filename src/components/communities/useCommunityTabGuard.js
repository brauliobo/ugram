import {communitiesStore, useCommunity, useJoinedCommunities} from '@stores/communities';

export function shouldCloseCommunityTab(options) {
  const {community} = options;
  if(community?._ === 'communityForbidden' ||
    (community?._ === 'community' && community.pFlags.left)) {
    return true;
  }
  return options.joinedCommunities !== null &&
    !options.joinedCommunities.some((item) => {
      return item.id.toChatId() === options.communityId;
    });
}

export default function useCommunityTabGuard(tab, communityId) {
  if(!communityId) {
    return () => {};
  }
  const community = useCommunity(() => communityId);
  const joinedCommunities = useJoinedCommunities();
  let closing = false;
  const check = () => {
    if(closing ||
      !shouldCloseCommunityTab({
        communityId,
        community: community(),
        joinedCommunities: joinedCommunities()
      })) {
      return;
    }
    closing = true;
    queueMicrotask(() => tab.close());
  };
  check();
  const unsubscribe = communitiesStore.subscribe(check);
  tab?.middlewareHelper?.onDestroy?.(unsubscribe);
  return unsubscribe;
}
