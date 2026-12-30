import {createVuePopup, withCancelButton} from '@components/popups/vuePopupLifecycle';
import './peer.scss';
import '@components/popups/confirmation.scss';

export class SimpleConfirmationPopup {
  constructor(options) {
    this.popup = createVuePopup({
      buttons: options.buttons,
      className: 'popup-peer popup-confirmation',
      descriptionArgs: options.descriptionArgs,
      descriptionLangKey: options.descriptionLangKey,
      managers: options.managers,
      testId: options.testId || 'simple-confirmation-popup',
      titleLangKey: options.titleLangKey
    });
    this.managers = this.popup.managers;
  }

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }

  show(...args) {
    return this.popup.show(...args);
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

  static show(options) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const settle = (callback) => {
        if(settled) return;
        settled = true;
        callback();
      };
      const buttons = withCancelButton([{
        ...options.button,
        callback: () => settle(resolve)
      }]);
      buttons.find((button) => button.isCancel).callback = () => settle(reject);
      const popup = new SimpleConfirmationPopup({
        buttons,
        descriptionArgs: options.descriptionArgs,
        descriptionLangKey: options.descriptionLangKey,
        managers: options.managers,
        testId: options.testId || 'simple-confirmation-popup',
        titleLangKey: options.titleLangKey
      });
      popup.addEventListener('closeAfterTimeout', () => settle(reject));
      popup.show();
    });
  }
}

export default SimpleConfirmationPopup;
