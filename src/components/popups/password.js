import PasswordPopupContent from '@components/popups/PasswordPopup.vue';
import {createVuePopup, withCancelButton} from '@components/popups/vuePopupLifecycle';
import {VueRegionMode} from '@/vue';
import {passwordErrorKey} from '@components/popups/popupBatch2Model';
import deferredPromise from '@helpers/cancellablePromise';
import I18n from '@lib/langPack';
import rootScope from '@lib/rootScope';
import '@components/popups/confirmation.scss';
import backend from '@backend';

export async function passwordPopup(options) {
  let state = await backend.privacy.getTwoFactorState();
  let password = '';
  let resolved = false;
  const deferred = deferredPromise();
  const popup = createVuePopup({
    bodyComponent: PasswordPopupContent,
    bodyProps: {
      hint: state.hint || '',
      recoveryAvailable: backend.model.auth.hasRecovery(state),
      onInput: (value) => {
        password = value;
        popup.setError();
      },
      onRecovery: options.onRecovery
    },
    buttons: withCancelButton([{
      id: 'confirm',
      isDefault: true,
      langArgs: options.button?.langArgs || [],
      langKey: options.button?.langKey || 'Confirm',
      testId: options.testId ? `${options.testId}-confirm` : 'password-popup-confirm',
      callback: async() => {
        try {
          const inputCheckPassword = await backend.privacy.verifyTwoFactorPassword({password, state});
          const result = await options.callback(inputCheckPassword);
          resolved = true;
          deferred.resolve(result);
          return true;
        } catch(error) {
          state = await backend.privacy.getTwoFactorState();
          popup.setBodyProps({
            hint: state.hint || '',
            recoveryAvailable: backend.model.auth.hasRecovery(state),
            onInput: (value) => {
              password = value;
              popup.setError();
            },
            onRecovery: options.onRecovery
          });
          popup.setError(I18n.format(passwordErrorKey(error), true));
          return false;
        }
      }
    }]),
    className: 'popup-confirmation popup-password-native',
    closable: options.closable !== false,
    descriptionArgs: options.descriptionLangArgs,
    descriptionLangKey: options.descriptionLangKey,
    keepBodyWhileLoading: true,
    mode: VueRegionMode.PURE_VAPOR,
    navigation: options.navigation,
    animateApp: options.animateApp,
    showAvatar: false,
    testId: options.testId || 'password-popup',
    titleArgs: options.titleLangArgs,
    titleLangKey: options.titleLangKey
  });
  popup.addEventListener('closeAfterTimeout', () => {
    if(!resolved) deferred.reject();
  });
  popup.show();
  return deferred;
}
