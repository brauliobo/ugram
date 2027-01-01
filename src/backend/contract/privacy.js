import {defineDomainContract, command, query} from './declare';

export const privacyContract = defineDomainContract({
  domain: 'privacy',
  methods: {
    verifyTwoFactorPassword: command({feature: 'privacy.twoFactor'}),
    cancelRecoveryEmail: query({feature: 'privacy.twoFactor'}),
    checkPassword: query({feature: 'privacy.twoFactor'}),
    confirmRecoveryEmail: command({feature: 'privacy.twoFactor'}),
    confirmPasswordResetEmail: command({feature: 'privacy.twoFactor'}),
    declinePasswordReset: command({feature: 'privacy.twoFactor'}),
    getAgeVerificationCountry: query({feature: 'privacy.contentFilter'}),
    getContentSettings: query({feature: 'privacy.contentFilter'}),
    getDefaultAutoDeletePeriod: query({feature: 'privacy.autoDelete'}),
    getGlobalSettings: query({feature: 'privacy.rules'}),
    getTwoFactorState: query({feature: 'privacy.twoFactor'}),
    getRule: query({feature: 'privacy.rules'}),
    getTemporaryPassword: query({feature: 'privacy.twoFactor'}),
    requestPasswordRecovery: command({feature: 'privacy.twoFactor'}),
    resendRecoveryEmail: command({feature: 'privacy.twoFactor'}),
    resetTwoFactorPassword: command({feature: 'privacy.twoFactor'}),
    resolveAgeVerificationBot: query({feature: 'privacy.contentFilter'}),
    setPeerAutoDeletePeriod: command({feature: 'privacy.autoDelete'}),
    setContentSettings: command({feature: 'privacy.contentFilter'}),
    setDefaultAutoDeletePeriod: command({feature: 'privacy.autoDelete'}),
    setGlobalSettings: command({feature: 'privacy.rules'}),
    setRule: command({feature: 'privacy.rules'}),
    updateTwoFactorSettings: command({feature: 'privacy.twoFactor'})
  }
});
