import {mountVue} from '@/vue';
import AgeVerificationPopupContent from '@components/popups/AgeVerificationPopup.vue';
import PopupElement from '@components/popups';
import deferredPromise from '@helpers/cancellablePromise';
import safeAssign from '@helpers/object/safeAssign';
import appImManager from '@lib/appImManager';
import useContentSettings from '@stores/contentSettings';
import styles from '@components/popups/ageVerification.module.scss';

export class AgeVerificationPopup extends PopupElement {
  constructor(options) {
    super(styles.popup, {
      title: 'AgeVerification.Title',
      body: true,
      closable: true,
      overlayClosable: true
    });
    this._switchedToWebApp = false;
    safeAssign(this, options);
    void this.construct();
  }

  async construct() {
    const appConfig = await this.managers.apiManager.getAppConfig();
    if(this.destroyed) return;

    const host = document.createElement('div');
    host.dataset.vueMountOwner = 'age-verification-popup';
    this.body.append(host);
    this.mountHandle = mountVue({
      component: AgeVerificationPopupContent,
      target: host,
      props: {
        country: appConfig.verify_age_country,
        onVerify: async() => {
          const username = appConfig.verify_age_bot_username || 'TelegramAge';
          const bot = await this.managers.appUsersManager.resolveUserByUsername(username);
          this._switchedToWebApp = true;
          this.destroy();
          appImManager.openWebApp({
            botId: bot.id,
            main: true,
            noConfirmation: true,
            forcePopup: true,
            onClose: () => this.onVerify(!!useContentSettings().ageVerified())
          });
        }
      }
    });
    this.addEventListener('closeAfterTimeout', () => {
      this.mountHandle.unmount();
      host.remove();
    });
  }

  static create() {
    const promise = deferredPromise();
    const popup = PopupElement.createPopup(AgeVerificationPopup, {
      onVerify: (verified) => promise.resolve(verified)
    });
    popup.addEventListener('close', () => {
      if(!popup._switchedToWebApp) promise.resolve(false);
    });
    popup.show();
    return promise;
  }
}
