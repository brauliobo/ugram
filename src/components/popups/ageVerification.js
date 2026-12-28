import AgeVerificationPopupContent from '@components/popups/AgeVerificationPopup.vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import {VueRegionMode} from '@/vue';
import deferredPromise from '@helpers/cancellablePromise';
import appImManager from '@lib/appImManager';
import useContentSettings from '@stores/contentSettings';

export class AgeVerificationPopup {
  constructor(options = {}) {
    this.options = options;
    this._switchedToWebApp = false;
    this.popup = createVuePopup({
      bodyComponent: AgeVerificationPopupContent,
      bodyProps: {
        country: undefined,
        onError: (error) => this.popup.setError(error),
        onLoadingChange: (loading) => this.popup.setLoading(loading),
        onVerify: () => this.verify()
      },
      className: 'age-verification-popup',
      closable: true,
      managers: options.managers,
      mode: VueRegionMode.PURE_VAPOR,
      showAvatar: false,
      testId: options.testId || 'age-verification-popup',
      titleLangKey: 'AgeVerification.Title'
    });
    this.managers = this.popup.managers;
    void this.load();
  }

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }

  show(...args) {
    this.popup.show(...args);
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

  async load() {
    this.popup.setLoading(true);
    try {
      this.appConfig = await this.popup.managers.apiManager.getAppConfig();
      if(this.destroyed) return;
      this.popup.setBodyProps({
        country: this.appConfig.verify_age_country,
        onError: (error) => this.popup.setError(error),
        onLoadingChange: (loading) => this.popup.setLoading(loading),
        onVerify: () => this.verify()
      });
      this.popup.setLoading(false);
    } catch(error) {
      if(!this.destroyed) this.popup.setError(error);
    }
  }

  async verify() {
    if(!this.appConfig) return false;
    const username = this.appConfig.verify_age_bot_username || 'TelegramAge';
    const bot = await this.popup.managers.appUsersManager.resolveUserByUsername(username);
    this._switchedToWebApp = true;
    this.destroy();
    (this.options.appImManager || appImManager).openWebApp({
      botId: bot.id,
      main: true,
      noConfirmation: true,
      forcePopup: true,
      onClose: () => this.options.onVerify?.(!!useContentSettings().ageVerified())
    });
    return true;
  }

  static create(options = {}) {
    const promise = deferredPromise();
    const popup = new AgeVerificationPopup({
      ...options,
      onVerify: (verified) => promise.resolve(verified)
    });
    popup.addEventListener('close', () => {
      if(!popup._switchedToWebApp) promise.resolve(false);
    });
    popup.show();
    return promise;
  }
}
