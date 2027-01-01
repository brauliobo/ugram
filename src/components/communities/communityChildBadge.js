import {mountVueRegion, VueRegionMode} from '@/vue';
import CommunityChildBadge from '@components/communities/CommunityChildBadge.vue';

export default function mountCommunityChildBadge(target, peerId, communityId) {
  return mountVueRegion({
    component: CommunityChildBadge,
    mode: VueRegionMode.PURE_VAPOR,
    props: {peerId, communityId},
    target
  });
}
