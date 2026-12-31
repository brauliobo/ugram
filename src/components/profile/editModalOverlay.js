import {mountVueRegion, VueRegionMode} from '@/vue';
import {getOverlayRoot} from '@helpers/appWindow';
import {getMiddleware} from '@helpers/middleware';
import {registerOverlayNavigation} from '@helpers/overlayNavigation';

let activeModalHandle;

export function mountOverlayEditModal({component, owner, createProps}) {
  activeModalHandle?.close();

  const restoreFocus = document.activeElement;
  const host = document.createElement('div');
  host.dataset.vueMountOwner = owner;
  (getOverlayRoot() || document.body).append(host);

  const middlewareHelper = getMiddleware();
  let closed = false;
  let releaseNavigation;
  let mountHandle;

  const close = () => {
    if(closed) {
      return;
    }
    closed = true;
    if(activeModalHandle?.close === close) {
      activeModalHandle = undefined;
    }
    releaseNavigation?.();
    releaseNavigation = undefined;
    mountHandle?.unmount();
    mountHandle = undefined;
    middlewareHelper.destroy();
    host.remove();
    if(restoreFocus?.isConnected && typeof restoreFocus.focus === 'function') {
      restoreFocus.focus();
    }
  };

  releaseNavigation = registerOverlayNavigation({
    type: 'popup',
    onClose: close
  });

  mountHandle = mountVueRegion({
    component,
    mode: VueRegionMode.PURE_VAPOR,
    target: host,
    props: createProps({
      close,
      middleware: middlewareHelper.get()
    })
  });

  activeModalHandle = {close};
  return activeModalHandle;
}
