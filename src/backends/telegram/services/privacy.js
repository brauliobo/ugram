import {createManagerService} from '../transport';

export const privacyBindings = Object.freeze({
  buildPasswordCheck: ['passwordManager', 'getInputCheckPassword'],
  cancelPasswordEmail: ['passwordManager', 'cancelPasswordEmail'],
  checkPassword: ['passwordManager', 'check'],
  confirmPasswordEmail: ['passwordManager', 'confirmPasswordEmail'],
  confirmPasswordResetEmail: ['passwordManager', 'confirmPasswordResetEmail'],
  declinePasswordReset: ['passwordManager', 'declinePasswordReset'],
  getContentSettings: ['appPrivacyManager', 'getContentSettings'],
  getDefaultAutoDeletePeriod: ['appPrivacyManager', 'getDefaultAutoDeletePeriod'],
  getGlobalPrivacySettings: ['appPrivacyManager', 'getGlobalPrivacySettings'],
  getPasswordState: ['passwordManager', 'getState'],
  getPrivacy: ['appPrivacyManager', 'getPrivacy'],
  getTmpPassword: ['passwordManager', 'getTmpPassword'],
  requestPasswordRecovery: ['passwordManager', 'requestRecovery'],
  resendPasswordEmail: ['passwordManager', 'resendPasswordEmail'],
  resetPassword: ['passwordManager', 'resetPassword'],
  setAutoDeletePeriodFor: ['appPrivacyManager', 'setAutoDeletePeriodFor'],
  setContentSettings: ['appPrivacyManager', 'setContentSettings'],
  setDefaultAutoDeletePeriod: ['appPrivacyManager', 'setDefaultAutoDeletePeriod'],
  setGlobalPrivacySettings: ['appPrivacyManager', 'setGlobalPrivacySettings'],
  setPrivacy: ['appPrivacyManager', 'setPrivacy'],
  updatePasswordSettings: ['passwordManager', 'updateSettings']
});

export function createPrivacyService(context) {
  return createManagerService(privacyBindings, context);
}
