import {VueRegionMode} from '@/vue';
import PasskeyFeatureDetailsPopup from '@components/popups/PasskeyFeatureDetailsPopup.vue';
import {createPasskeysController} from '@components/vueTabs/passkeysController';
import IS_WEB_AUTHN_SUPPORTED from '@environment/webAuthn';
import rootScope from '@lib/rootScope';
import {toastNew} from '@components/toast';
import {createVuePopup} from './vuePopupLifecycle';
import backend from '@backend';

function createDefaultController() {
  return createPasskeysController({
    accountManager: backend.account
  });
}

class PasskeyPopup {
  constructor(options) {
    this.popup = createVuePopup({
      className: 'popup-passkey',
      closable: true,
      layoutComponent: PasskeyFeatureDetailsPopup,
      layoutProps: {
        controller: options.controller,
        supported: IS_WEB_AUTHN_SUPPORTED,
        onClose: () => this.popup.hide(),
        onCreation: options.onCreation,
        onError: options.onError
      },
      managers: undefined,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'passkey-popup'
    });
    this.popup.addEventListener('closeAfterTimeout', () => {
      if(options.ownsController) options.controller.dispose();
    });
    this.popup.show();
  }

  hide() {
    this.popup.hide();
  }
}

export async function createPasskey() {
  const controller = createDefaultController();
  try {
    const passkey = await controller.register();
    toastNew({langPackKey: 'Passkey.Created'});
    return passkey;
  } catch(error) {
    toastNew({langPackKey: 'Passkey.CreationError'});
    throw error;
  } finally {
    controller.dispose();
  }
}

export default function showPasskeyPopup(options = {}) {
  if(typeof options === 'function') options = {onCreation: options};
  const controller = options.controller || createDefaultController();
  const popup = new PasskeyPopup({
    ...options,
    controller,
    ownsController: !options.controller
  });
  return () => popup.hide();
}
