import {mountVueRegion, VueRegionMode} from '@/vue';
import CommunityAvatar from '@components/vueTabs/CommunityAvatar.vue';
import {getMiddleware} from '@helpers/middleware';
import {getChat} from '@stores/peers';

export default function createCommunityAvatarElement(communityId, size, options = {}) {
  const host = document.createElement('div');
  const middlewareHelper = options.middlewareHelper || getMiddleware();
  const community = options.community || getChat(communityId);
  const mount = mountVueRegion({
    component: CommunityAvatar,
    mode: VueRegionMode.PURE_VAPOR,
    props: {
      middleware: options.middleware || middlewareHelper.get(),
      peerId: communityId.toPeerId(true),
      size,
      title: options.title || community?.title || ''
    },
    target: host
  });
  let disposed = false;

  return {
    dispose() {
      if(disposed) return;
      disposed = true;
      mount.unmount();
      if(!options.middlewareHelper) middlewareHelper.destroy();
    },
    element: host.firstElementChild
  };
}
