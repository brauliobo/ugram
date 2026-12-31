export const privacyContract = Object.freeze({
  domain: 'privacy',
  capability: 'core',
  methods: Object.freeze([
    'buildPasswordCheck',
    'cancelPasswordEmail',
    'checkPassword',
    'confirmPasswordEmail',
    'confirmPasswordResetEmail',
    'declinePasswordReset',
    'getContentSettings',
    'getDefaultAutoDeletePeriod',
    'getGlobalPrivacySettings',
    'getPasswordState',
    'getPrivacy',
    'getTmpPassword',
    'requestPasswordRecovery',
    'resendPasswordEmail',
    'resetPassword',
    'setAutoDeletePeriodFor',
    'setContentSettings',
    'setDefaultAutoDeletePeriod',
    'setGlobalPrivacySettings',
    'setPrivacy',
    'updatePasswordSettings'
  ])
});
