import {VueRegionMode} from '@/vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import WebAppPermissionPopup from './WebAppPermissionPopup.vue';

const NATIVE_PERMISSION_CONFIG = {
  write_access: {
    titleLangKey: 'WebApp.WriteAccess.Title',
    descriptionLangKey: 'WebApp.WriteAccess.Description',
    confirmLangKey: 'OK'
  },
  phone: {
    titleLangKey: 'ShareYouPhoneNumberTitle',
    descriptionLangKey: 'AreYouSureShareMyContactInfoBot',
    confirmLangKey: 'OK'
  }
};

export class WebAppPermissionController {
  constructor(options = {}, kind) {
    this.finished = false;
    const nativeConfig = NATIVE_PERMISSION_CONFIG[kind];
    const popupOptions = nativeConfig ? {
      className: 'popup-web-app-permission',
      titleLangKey: options.titleLangKey || nativeConfig.titleLangKey,
      descriptionLangKey: options.descriptionLangKey || nativeConfig.descriptionLangKey,
      descriptionArgs: options.descriptionArgs ?? (kind === 'write_access' ? [options.botTitle || String(options.botId || '')] : undefined),
      buttons: [
        {
          id: 'cancel',
          langKey: 'Cancel',
          isCancel: true,
          callback: () => {
            this.dispatchFinish(false);
          }
        },
        {
          id: 'confirm',
          langKey: options.confirmLangKey || nativeConfig.confirmLangKey,
          isDefault: true,
          callback: () => {
            this.dispatchFinish(true);
          }
        }
      ],
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: `web-app-${kind}-permission`
    } : {
      className: 'popup-web-app-permission',
      layoutComponent: WebAppPermissionPopup,
      layoutProps: {kind, ...options},
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: `web-app-${kind}-permission`
    };
    this.popup = createVuePopup(popupOptions);
    this.popup.finish = (value) => this.finish(value);
    this.popup.addEventListener('close', () => {
      if(!this.finished) this.dispatchFinish(false);
    });
    this.popup.show();
  }

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }

  dispatchFinish(value) {
    if(this.finished) return;
    this.finished = true;
    this.popup.dispatchEvent('finish', value);
  }

  finish(value) {
    this.dispatchFinish(value);
    this.popup.hide();
  }

  show() {
    this.popup.show();
    return this;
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

export class PopupWebAppWriteAccess extends WebAppPermissionController {
  constructor(options = {}) {
    super(options, 'write_access');
  }
}

export class PopupWebAppPhoneAccess extends WebAppPermissionController {
  constructor(options = {}) {
    super(options, 'phone');
  }
}
