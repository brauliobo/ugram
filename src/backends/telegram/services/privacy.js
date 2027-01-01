import {createManagerService} from '../transport';
import {toTelegramPrivacyKey} from '../model/input/privacy';

export const privacyBindings = Object.freeze({
  verifyTwoFactorPassword: ['passwordManager', 'getInputCheckPassword', ({password, state}) => [password, state]],
  cancelRecoveryEmail: ['passwordManager', 'cancelPasswordEmail'],
  checkPassword: ['passwordManager', 'check'],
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
  return createManagerService(privacyBindings, context);
}
