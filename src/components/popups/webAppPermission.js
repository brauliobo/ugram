import {VueRegionMode} from '@/vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import WebAppPermissionPopup from './WebAppPermissionPopup.vue';

export class WebAppPermissionController {
  constructor(options = {}, kind) {
    this.finished = false;
    this.popup = createVuePopup({
      className: 'popup-web-app-permission',
      layoutComponent: WebAppPermissionPopup,
      layoutProps: {kind, ...options},
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: `web-app-${kind}-permission`
    });
    this.popup.addEventListener('close', () => {
      if(!this.finished) this.dispatchFinish(false);
    });
    this.popup.show();
  }

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }

  dispatchFinish(value) {
    this.finished = true;
    this.popup.dispatchEvent('finish', value);
  }

  finish(value) {
    this.dispatchFinish(value);
    this.popup.hide();
  }

  hide() {
    this.popup.hide();
  }

  destroy() {
    this.popup.destroy();
  }

  get destroyed() {
    return this.popup.destroyed;
  }
}
