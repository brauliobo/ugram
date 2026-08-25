import {mountVue} from '@/vue';
import PopupElement from '@components/popups';
import PasskeyFeatureDetailsPopup from '@components/popups/PasskeyFeatureDetailsPopup.vue';
import {createPasskeysController} from '@components/vueTabs/passkeysController';
import IS_WEB_AUTHN_SUPPORTED from '@environment/webAuthn';
import rootScope from '@lib/rootScope';
import {toastNew} from '@components/toast';
import styles from '@components/popups/featureDetails.module.scss';

function createDefaultController() {
  return createPasskeysController({
    accountManager: rootScope.managers.appAccountManager
  });
}

class PasskeyPopup extends PopupElement {
  constructor(options) {
    super(styles.popup, {
      body: true,
      closable: true,
      overlayClosable: true,
      old: true
    });
    this.container.classList.add(styles.popupContainer);
    this.header.classList.add(styles.popupHeader);
    this.btnClose.classList.add(styles.popupCloseButton);
    const host = document.createElement('div');
    host.dataset.vueMountOwner = 'passkey-feature-popup';
    this.body.append(host);
    this.mountHandle = mountVue({
      component: PasskeyFeatureDetailsPopup,
      target: host,
      props: {
        controller: options.controller,
        supported: IS_WEB_AUTHN_SUPPORTED,
        onClose: () => this.hide(),
        onCreation: (passkey) => {
          toastNew({langPackKey: 'Passkey.Created'});
          options.onCreation?.(passkey);
        },
        onError: () => toastNew({langPackKey: 'Passkey.CreationError'})
      }
    });
    this.addEventListener('closeAfterTimeout', () => {
      this.mountHandle.unmount();
      host.remove();
      if(options.ownsController) options.controller.dispose();
    });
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
  const popup = PopupElement.createPopup(PasskeyPopup, {
    ...options,
    controller,
    ownsController: !options.controller
  });
  popup.show();
  return () => popup.hide();
}
