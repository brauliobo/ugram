import {mountVueRegion, VueRegionMode} from '@/vue';
import {getOverlayRoot} from '@helpers/appWindow';
import appNavigationController from '@components/appNavigationController';
import StoryViewer from '@components/stories/StoryViewer.vue';
import {createStoryViewerController} from '@components/stories/storyViewerModel';

let activeViewer;

export function openStoriesViewer(options) {
  activeViewer?.dispose();
  const host = document.createElement('div');
  host.dataset.vueMountOwner = 'story-viewer';
  let handle;
  const controller = createStoryViewerController({
    ...options,
    onEdit: (story, override) => import('@components/stories/storyEditor').then(({openStoryEditor}) => new Promise((resolve) => {
      const popup = openStoryEditor({
        peerId: options.peerId,
        story,
        initialCaption: override?.caption,
        initialPrivacyType: override?.privacyType,
        onSaved: resolve
      });
      popup.addEventListener('close', () => resolve(undefined), {once: true});
    })),
    onClose: () => handle?.dispose()
  });
  const mount = mountVueRegion({
    component: StoryViewer,
    mode: VueRegionMode.PURE_VAPOR,
    props: {controller},
    target: host
  });
  getOverlayRoot().append(host);
  let disposed = false;
  const navItem = {
    type: 'popup',
    onPop: () => handle?.dispose()
  };
  appNavigationController.pushItem(navItem);
  handle = {
    controller,
    element: host,
    dispose() {
      if(disposed)
        return;
      disposed = true;
      appNavigationController.removeItem(navItem);
      if(activeViewer?.controller === controller)
        activeViewer = undefined;
      mount.unmount();
      controller.dispose();
      host.remove();
      options.target?.focus?.();
    }
  };
  activeViewer = handle;
  return handle;
}
