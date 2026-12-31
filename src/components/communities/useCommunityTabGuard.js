import {communitiesStore, useCommunity, useJoinedCommunities} from '@stores/communities';
import backend from '@backend';

export function shouldCloseCommunityTab(options) {
  const {community} = options;
  if(backend.model.peer.isCommunity(community) &&
    (backend.model.peer.isForbidden(community) || backend.model.peer.isLeft(community))) {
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
