import {communitiesStore} from '@stores/communities';

export function createCommunitiesAdapter(source = communitiesStore) {
  return {
    getSnapshot: source.getSnapshot,
    getCommunity: (communityId) => source.useCommunity(communityId).getSnapshot(),
    getCommunityFull: (communityId) => source.useCommunityFull(communityId).getSnapshot(),
    getCommunityPeerLinkRequests: (communityId) => {
      return source.useCommunityPeerLinkRequests(communityId).getSnapshot();
    },
    getJoinedCommunities: () => source.useJoinedCommunities().getSnapshot(),
    subscribe(listener, lifecycle) {
      if(lifecycle.disposed) return () => {};
      const unsubscribeSource = source.subscribe(listener);
      let subscribed = true;
      const unregisterLifecycle = lifecycle.onDispose(() => unsubscribe());
      function unsubscribe() {
        if(!subscribed) return;
        subscribed = false;
        unsubscribeSource();
        unregisterLifecycle();
      }
      return unsubscribe;
    }
  };
}
