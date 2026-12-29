import {mountVueRegion, VueRegionMode} from '@/vue';
import appNavigationController from '@components/appNavigationController';
import {getOverlayRoot} from '@helpers/appWindow';
import {getMiddleware} from '@helpers/middleware';
import overlayCounter from '@helpers/overlayCounter';

let activeModalHandle;

export function mountOverlayEditModal({component, owner, createProps}) {
  activeModalHandle?.close();

  const host = document.createElement('div');
  host.dataset.vueMountOwner = owner;
  (getOverlayRoot() || document.body).append(host);

  const middlewareHelper = getMiddleware();
  let closed = false;
  let unregisterEscape;
  let mountHandle;

  const close = () => {
    if(closed) {
      return;
    }
    closed = true;
    if(activeModalHandle?.close === close) {
      activeModalHandle = undefined;
    }
    unregisterEscape?.();
    unregisterEscape = undefined;
    overlayCounter.isOverlayActive = false;
    mountHandle?.unmount();
    mountHandle = undefined;
    middlewareHelper.destroy();
    host.remove();
  };

  overlayCounter.isOverlayActive = true;
  unregisterEscape = appNavigationController.registerEscapeHandler(() => {
    close();
    return false;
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
