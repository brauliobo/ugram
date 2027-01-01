import {AuthStepKind} from '@backend/contract/auth';
import {invokeTelegramManager} from '../../transport';
import {mapTelegramAuthError} from './errors';

export function startSignUpStep(machine, context, authCode = {}) {
  machine.internal.signUpAuthCode = {
    phone_number: authCode.phone_number,
    phone_code_hash: authCode.phone_code_hash
  };

  void invokeTelegramManager('appStateManager', 'pushToState', ['authState', {
    _: 'authStateSignUp',
    authCode: machine.internal.signUpAuthCode
  }], context).catch(() => {});

  return machine.setStep({
    kind: AuthStepKind.SIGNUP,
    fields: ['firstName', 'lastName', 'avatar']
  });
}

export async function submitSignUpStep(machine, context, payload = {}) {
  const authCode = machine.internal.signUpAuthCode || {};
  const firstName = String(payload.firstName || '').trim();
  const lastName = String(payload.lastName || '').trim();
  try {
    const response = await invokeTelegramManager('appAccountManager', 'signUp', [{
      phone_number: authCode.phone_number,
      phone_code_hash: authCode.phone_code_hash,
      first_name: firstName,
      last_name: lastName
    }], context);
    if(response?._ === 'auth.authorization') {
      if(payload.avatarUpload) {
        try {
          const avatarInput = typeof payload.avatarUpload === 'function' ?
            await payload.avatarUpload() :
            payload.avatarUpload;
          if(avatarInput) {
            await invokeTelegramManager('appProfileManager', 'uploadProfilePhoto', [avatarInput], context);
          }
        } catch {
          // Avatar upload is best-effort after sign-up succeeds
        }
      }
      return machine.setAuthenticated(response.user?.id);
    }
    return machine.setStep({...machine.currentStep, error: mapTelegramAuthError(response?._)});
  } catch(error) {
    return machine.setStep({...machine.currentStep, error: mapTelegramAuthError(error)});
  }
}
