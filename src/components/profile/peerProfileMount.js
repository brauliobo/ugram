import {mountVueRegion, VueRegionMode} from '@/vue';
import {getMiddleware} from '@helpers/middleware';
import PeerProfile from './PeerProfile.vue';
import {createPeerProfileController} from './peerProfileController';

export function createPeerProfileMount(options) {
  const host = document.createElement('div');
  host.className = 'peer-profile-vue-mount';
  host.dataset.vueMountOwner = 'peer-profile';
  const middlewareHelper = getMiddleware();
  const middleware = middlewareHelper.get();
  const controller = createPeerProfileController(options, {
    eventSource: options.eventSource,
    fullPeerAccessor: options.fullPeerAccessor,
    managers: options.managers,
    myId: options.myId,
    peerAccessor: options.peerAccessor,
    peer: options.peer,
    fullPeer: options.fullPeer
  });
  const mount = mountVueRegion({
    component: PeerProfile,
    mode: VueRegionMode.PURE_VAPOR,
    props: {
      avatarControllerFactory: options.avatarControllerFactory,
      controller,
      middleware
    },
    target: host
  });
  if(options.searchSuperContainer) host.append(options.searchSuperContainer);
  let disposed = false;
  const dispose = () => {
    if(disposed) return;
    disposed = true;
    mount.unmount();
    controller.dispose();
    middlewareHelper.destroy();
    options.searchSuperContainer?.remove();
    host.remove();
  };
  options.middlewareHelper?.onDestroy(dispose);
  return {
    controller,
    dispose,
    element: host,
    ready: Promise.resolve(),
    unmount: dispose
  };
}

export default createPeerProfileMount;
