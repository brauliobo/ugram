import backend from '@backend';
import {AuthCodeDelivery, AuthErrorKind} from '@backend/contract/auth';
import InputField from '@components/inputField';
import TelInputField from '@components/telInputField';
import PopupElement from '@components/popups';
import PopupPeer from '@components/popups/peer';
import {toastNew} from '@components/toast';

const errors = {
  [AuthErrorKind.IDENTIFIER_OCCUPIED]: 'PhoneNumberOccupied',
  [AuthErrorKind.INVALID_IDENTIFIER]: 'Login.Code.PhoneInvalid',
  [AuthErrorKind.PHONE_FLOOD]: 'Login.Code.PhoneFlood',
  [AuthErrorKind.PHONE_BANNED]: 'Login.Code.PhoneBanned',
  [AuthErrorKind.INVALID_CODE]: 'Login.InvalidCode',
  [AuthErrorKind.CODE_EXPIRED]: 'Login.CodeExpired',
  [AuthErrorKind.FLOOD_WAIT]: 'PhoneCodeWait',
  [AuthErrorKind.RESEND_UNAVAILABLE]: 'Login.Code.ResendUnavailable'
};

const deliveryLabels = {
  [AuthCodeDelivery.APP]: 'Login.Code.SentInApp',
  [AuthCodeDelivery.SMS]: 'Login.Code.SentSms',
  [AuthCodeDelivery.CALL]: 'Login.Code.SentCall'
};

function phoneAction(action) {
  let retryAt = 0;
  return async() => {
    try {
      if(retryAt > Date.now()) {
        toastNew({langPackKey: 'PhoneCodeWait', langPackArguments: [Math.ceil((retryAt - Date.now()) / 1000)]});
        return false;
      }
      return await action();
    } catch(error) {
      if(error.waitTime) retryAt = Date.now() + error.waitTime * 1000;
      toastNew({langPackKey: errors[error.kind] || 'Error.AnError', langPackArguments: [error.waitTime]});
      return false;
    }
  };
}

function showCode(phone, step, changing) {
  const inputField = new InputField({
    label: 'Code',
    plainText: true,
    required: true,
    validate: () => !step.length || inputField.value.length === step.length
  });
  inputField.input.autocomplete = 'one-time-code';
  inputField.input.inputMode = 'numeric';
  const buttons = [{
    langKey: 'Confirm',
    callback: phoneAction(async() => {
      const code = inputField.value;
      if(changing) await backend.account.changePhone({phone, challenge: step.challenge, code});
      else if(!await backend.account.confirmPhone(step.challenge, code)) return false;
      toastNew({langPackKey: changing ? 'PhoneChanged' : 'PhoneConfirmed'});
    })
  }];
  if(step.canResend) {
    buttons.push({
      langKey: 'ResendCode',
      callback: phoneAction(async() => {
        const seconds = Math.ceil((step.resendAt - Date.now()) / 1000);
        if(seconds > 0) {
          toastNew({langPackKey: 'PhoneCodeWait', langPackArguments: [seconds]});
          return false;
        }
        const next = await backend.account.resendPhoneCode(phone, step.challenge);
        if(active()) showCode(phone, next, changing);
      })
    });
  }
  const popup = PopupElement.createPopup(PopupPeer, 'popup-phone-code', {
    titleLangKey: 'ConfirmPhoneTitle',
    titleLangArgs: [phone],
    descriptionLangKey: deliveryLabels[step.delivery],
    inputField,
    buttons
  });
  const active = popup.middlewareHelper.get();
  popup.show();
}

export function changePhone() {
  const inputField = new TelInputField({plainText: true, required: true});
  const popup = PopupElement.createPopup(PopupPeer, 'popup-change-phone', {
    titleLangKey: 'ChangePhoneNumber',
    descriptionLangKey: 'ChangePhoneHelp',
    inputField,
    buttons: [{
      langKey: 'Next',
      callback: phoneAction(async() => {
        const phone = inputField.value.replace(/\D/g, '');
        const step = await backend.account.startPhoneChange(phone);
        if(active()) showCode(phone, step, true);
      })
    }]
  });
  const active = popup.middlewareHelper.get();
  popup.show();
}

export function confirmPhone(phone, hash) {
  return phoneAction(async() => showCode(phone, await backend.account.startPhoneConfirmation(hash), false))();
}
