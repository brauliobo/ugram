import {mountVueRegion, VueRegionMode} from '@/vue';
import {getOverlayRoot} from '@helpers/appWindow';
import {registerOverlayNavigation} from '@helpers/overlayNavigation';
import ProfileDetailViewer from './ProfileDetailViewer.vue';
import {createProfileDetailViewerController} from './profileDetailViewerController';

let activeViewer;

export function mountProfileDetailViewer(options) {
  let disposed = false;
  let releaseNavigation;
  let dispose;
  const host = document.createElement('div');
  host.dataset.vueMountOwner = 'profile-detail-viewer';
  const controller = createProfileDetailViewerController({...options, onClose: () => dispose()}, options.dependencies);
  const mount = mountVueRegion({
    component: ProfileDetailViewer,
    mode: VueRegionMode.PURE_VAPOR,
    props: {controller},
    target: host
  });
  getOverlayRoot().append(host);
  dispose = () => {
    if(disposed) return;
    disposed = true;
    if(activeViewer?.controller === controller) activeViewer = undefined;
    releaseNavigation?.();
    releaseNavigation = undefined;
    mount.unmount();
    controller.dispose();
    host.remove();
  };
  releaseNavigation = registerOverlayNavigation({
    type: 'media',
    onClose: dispose
  });
  const handle = {controller, dispose, element: host};
  activeViewer = handle;
  return handle;
}

export function openAvatarPhotoViewer(options) {
  activeViewer?.dispose();
  return mountProfileDetailViewer({...options, kind: 'avatar'});
}

export function openPinnedGiftViewer(options) {
  activeViewer?.dispose();
  return mountProfileDetailViewer({...options, kind: 'gift'});
}
