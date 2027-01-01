import {createManagerService} from '../transport';
import {toTelegramPrivacyKey} from '../model/input/privacy';

export const privacyBindings = Object.freeze({
  verifyTwoFactorPassword: ['passwordManager', 'check', ({password, state}) => [password, state]],
  cancelRecoveryEmail: ['passwordManager', 'cancelPasswordEmail'],
  confirmRecoveryEmail: ['passwordManager', 'confirmPasswordEmail'],
  confirmPasswordResetEmail: ['passwordManager', 'confirmPasswordResetEmail'],
  declinePasswordReset: ['passwordManager', 'declinePasswordReset'],
  getAgeVerificationCountry: ['appPrivacyManager', 'getAgeVerificationCountry'],
  getContentSettings: ['appPrivacyManager', 'getContentSettings'],
  getDefaultAutoDeletePeriod: ['appPrivacyManager', 'getDefaultAutoDeletePeriod'],
  getGlobalSettings: ['appPrivacyManager', 'getGlobalPrivacySettings'],
  getTwoFactorState: ['passwordManager', 'getState'],
  getRule: ['appPrivacyManager', 'getPrivacy', (key) => [toTelegramPrivacyKey(key)]],
  getTemporaryPassword: ['passwordManager', 'getTmpPassword'],
  requestPasswordRecovery: ['passwordManager', 'requestRecovery'],
  resendRecoveryEmail: ['passwordManager', 'resendPasswordEmail'],
  resetTwoFactorPassword: ['passwordManager', 'resetPassword'],
  resolveAgeVerificationBot: ['appPrivacyManager', 'resolveAgeVerificationBot'],
  setPeerAutoDeletePeriod: ['appPrivacyManager', 'setAutoDeletePeriodFor'],
  setContentSettings: ['appPrivacyManager', 'setContentSettings', ({sensitiveEnabled}) => [{sensitive_enabled: sensitiveEnabled}]],
  setDefaultAutoDeletePeriod: ['appPrivacyManager', 'setDefaultAutoDeletePeriod'],
  setGlobalSettings: ['appPrivacyManager', 'setGlobalPrivacySettings'],
  setRule: ['appPrivacyManager', 'setPrivacy', (key, rules) => [toTelegramPrivacyKey(key), rules]],
  updateTwoFactorSettings: ['passwordManager', 'updateSettings']
});

export function createPrivacyService(context) {
  const service = createManagerService(privacyBindings, context);
  const update = service.updateTwoFactorSettings;
  service.updateTwoFactorSettings = async(settings) => {
    try {
      await update(settings);
      return {status: 'saved'};
    } catch(error) {
      const confirmation = /^EMAIL_UNCONFIRMED_(\d+)$/.exec(error.type);
      if(!confirmation) throw error;
      return {status: 'confirmation', length: Number(confirmation[1])};
    }
  };
  return service;
}
