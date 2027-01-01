import {createVuePopup, withCancelButton} from '@components/popups/vuePopupLifecycle';
import './peer.scss';
import '@components/popups/confirmation.scss';

export default function showSimpleConfirmation(options) {
  return new Promise((resolve, reject) => {
    const buttons = withCancelButton([{...options.button, callback: () => resolve()}]);
    buttons.find((button) => button.isCancel).callback = () => reject();
    const popup = createVuePopup({
      buttons,
      className: 'popup-peer popup-confirmation',
      descriptionArgs: options.descriptionArgs,
      descriptionLangKey: options.descriptionLangKey,
      testId: options.testId || 'simple-confirmation-popup',
      titleLangKey: options.titleLangKey
    });
    popup.addEventListener('closeAfterTimeout', () => reject());
    popup.show();
  });
}
