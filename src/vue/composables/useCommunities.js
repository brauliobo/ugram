import {computed, onBeforeUnmount, ref} from 'vue';
import {createCommunitiesAdapter} from '@/vue/adapters/communities';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';

const read = (value) => typeof value === 'function' ? value() : value?.value ?? value;

export default function useCommunities(options = {}) {
  const adapter = options.adapter || createCommunitiesAdapter();
  const lifecycle = createAdapterLifecycle();
  const revision = ref(0);
  const communityId = options.communityId;
  let lastJoinedCommunities = adapter.getJoinedCommunities();
  adapter.subscribe(() => {
    if(communityId === undefined) {
      const nextJoined = adapter.getJoinedCommunities();
      if(nextJoined === lastJoinedCommunities) {
        return;
      }
      lastJoinedCommunities = nextJoined;
    }
    revision.value++;
  }, lifecycle);
  onBeforeUnmount(() => lifecycle.dispose());

  const community = computed(() => {
    revision.value;
    return communityId === undefined ? undefined : adapter.getCommunity(read(communityId));
  });
  const full = computed(() => {
    revision.value;
    return communityId === undefined ? undefined : adapter.getCommunityFull(read(communityId));
  });
  const requests = computed(() => {
    revision.value;
    return communityId === undefined ? undefined : adapter.getCommunityPeerLinkRequests(read(communityId));
  });
  const joinedCommunities = computed(() => {
    revision.value;
    return adapter.getJoinedCommunities();
  });

  return {adapter, community, full, joinedCommunities, requests, revision};
}
