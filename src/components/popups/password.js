import PasswordPopupContent from '@components/popups/PasswordPopup.vue';
import {createVuePopup, withCancelButton} from '@components/popups/vuePopupLifecycle';
import {VueRegionMode} from '@/vue';
import {passwordErrorKey} from '@components/popups/popupBatch2Model';
import deferredPromise from '@helpers/cancellablePromise';
import I18n from '@lib/langPack';
import rootScope from '@lib/rootScope';
import '@components/popups/confirmation.scss';

export async function passwordPopup(options) {
  const managers = options.managers || rootScope.managers;
  let state = await managers.passwordManager.getState();
  let password = '';
  let resolved = false;
  const deferred = deferredPromise();
  const popup = createVuePopup({
    bodyComponent: PasswordPopupContent,
    bodyProps: {
      hint: state.hint || '',
      recoveryAvailable: !!state.pFlags?.has_recovery,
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
          const inputCheckPassword = await popup.managers.passwordManager.getInputCheckPassword(password, state);
          const result = await options.callback(inputCheckPassword);
          resolved = true;
          deferred.resolve(result);
          return true;
        } catch(error) {
          popup.setError(I18n.format(passwordErrorKey(error), true));
          state = await popup.managers.passwordManager.getState();
          popup.setBodyProps({
            hint: state.hint || '',
            recoveryAvailable: !!state.pFlags?.has_recovery,
            onInput: (value) => {
              password = value;
              popup.setError();
            },
            onRecovery: options.onRecovery
          });
          return false;
        }
      }
    }]),
    className: 'popup-confirmation popup-password-native',
    closable: options.closable !== false,
    descriptionArgs: options.descriptionLangArgs,
    descriptionLangKey: options.descriptionLangKey,
    keepBodyWhileLoading: true,
    managers: options.managers,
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
