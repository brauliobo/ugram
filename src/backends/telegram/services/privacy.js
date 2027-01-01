import {createManagerService} from '../transport';

export const privacyBindings = Object.freeze({
  buildPasswordCheck: ['passwordManager', 'getInputCheckPassword'],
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
  getRule: ['appPrivacyManager', 'getPrivacy'],
  getTemporaryPassword: ['passwordManager', 'getTmpPassword'],
  requestPasswordRecovery: ['passwordManager', 'requestRecovery'],
  resendRecoveryEmail: ['passwordManager', 'resendPasswordEmail'],
  resetTwoFactorPassword: ['passwordManager', 'resetPassword'],
  resolveAgeVerificationBot: ['appPrivacyManager', 'resolveAgeVerificationBot'],
  setPeerAutoDeletePeriod: ['appPrivacyManager', 'setAutoDeletePeriodFor'],
  setContentSettings: ['appPrivacyManager', 'setContentSettings', ({sensitiveEnabled}) => [{sensitive_enabled: sensitiveEnabled}]],
  setDefaultAutoDeletePeriod: ['appPrivacyManager', 'setDefaultAutoDeletePeriod'],
  setGlobalSettings: ['appPrivacyManager', 'setGlobalPrivacySettings'],
  setRule: ['appPrivacyManager', 'setPrivacy'],
  updateTwoFactorSettings: ['passwordManager', 'updateSettings']
});

export function createPrivacyService(context) {
  return createManagerService(privacyBindings, context);
}
