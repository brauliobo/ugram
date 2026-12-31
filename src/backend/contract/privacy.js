import {defineDomainContract, command, query} from './declare';

export const privacyContract = defineDomainContract({
  domain: 'privacy',
  methods: {
    buildPasswordCheck: command({feature: 'core'}),
    cancelPasswordEmail: query({feature: 'core'}),
    checkPassword: query({feature: 'core'}),
    confirmPasswordEmail: command({feature: 'core'}),
    confirmPasswordResetEmail: command({feature: 'core'}),
    declinePasswordReset: command({feature: 'core'}),
    getContentSettings: query({feature: 'core'}),
    getDefaultAutoDeletePeriod: query({feature: 'core'}),
    getGlobalPrivacySettings: query({feature: 'core'}),
    getPasswordState: query({feature: 'core'}),
    getPrivacy: query({feature: 'core'}),
    getTmpPassword: query({feature: 'core'}),
    requestPasswordRecovery: command({feature: 'core'}),
    resendPasswordEmail: command({feature: 'core'}),
    resetPassword: command({feature: 'core'}),
    setAutoDeletePeriodFor: command({feature: 'core'}),
    setContentSettings: command({feature: 'core'}),
    setDefaultAutoDeletePeriod: command({feature: 'core'}),
    setGlobalPrivacySettings: command({feature: 'core'}),
    setPrivacy: command({feature: 'core'}),
    updatePasswordSettings: command({feature: 'core'})
  }
});
