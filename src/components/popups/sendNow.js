import {createVuePopup, withCancelButton} from '@components/popups/vuePopupLifecycle';
import backend from '@backend';

export default class PopupSendNow {
  constructor(peerId, mids, onConfirm, options = {}) {
    const count = mids.length;
    this.popup = createVuePopup({
      animateApp: options.animateApp,
      buttons: withCancelButton([{
        langKey: 'Send',
        testId: 'send-now-confirm',
        callback: () => {
          onConfirm?.();
          return backend.messages.sendScheduledMessages(peerId, mids);
        }
      }]),
      className: 'popup-delete-chat popup-send-now',
      description: count > 1 ? `Send ${count} messages now?` : 'Send message now?',
      managers: options.managers,
      navigation: options.navigation,
      showAvatar: false,
      testId: options.testId || 'send-now-popup',
      title: `Send Message${count > 1 ? 's' : ''} Now`
    });
    this.popup.show();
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
}
