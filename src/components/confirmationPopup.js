import classNames from '@helpers/string/classNames';
import PopupElement, { addCancelButton } from '@components/popups';
import PopupPeer from '@components/popups/peer';
import '@components/popups/confirmation.scss';
export function isConfirmationCanceled(error) {
    return error === undefined || error === 'canceled' || error === 'closed';
}
export function ignoreConfirmationCancel(error) {
    if (!isConfirmationCanceled(error)) {
        throw error;
    }
}
export default function confirmationPopup(options) {
  return new Promise((resolve, reject) => {
    var _a, _b;
    const {button, checkbox, rejectWithReason} = options;
    button.callback = (e, set) => {
      if(checkbox || !set) {
        resolve(set ? !!set.size : undefined);
      } else {
        resolve(options.checkboxes.map((checkbox) => set.has(checkbox.text)));
      }
    };
    const isAlert = !options.buttons && button?.isCancel;
    const buttons = addCancelButton(options.buttons || [button]);
    const cancelButton = !isAlert && buttons.find((button) => button.isCancel);
    if(cancelButton) {
      cancelButton.callback = () => {
        reject(rejectWithReason ? 'canceled' : undefined);
      };
    }
    options.buttons = buttons;
    (_a = options.checkboxes) !== null && _a !== void 0 ? _a : (options.checkboxes = checkbox && [checkbox]);
    const popup = PopupElement.createPopup(PopupPeer, classNames('popup-confirmation', options.className), options);
    (_b = options.onPopup) === null || _b === void 0 ? void 0 : _b.call(options, popup);
    popup.addEventListener('closeAfterTimeout', () => {
      if(isAlert) {
        resolve(undefined);
      } else {
        reject(rejectWithReason ? 'closed' : undefined);
      }
    });
    popup.show();
  });
}
