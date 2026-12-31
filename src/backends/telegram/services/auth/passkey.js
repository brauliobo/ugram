import {AuthErrorKind, AuthStepKind} from '@backend/contract/auth';
import AccountController from '@lib/accounts/accountController';
import {getInputPasskeyCredential} from '@appManagers/utils/account/getInputPasskeyResponse';
import {invokeTelegramManager} from '../../transport';
import {mapTelegramAuthError} from './errors';

export async function startPasskeyStep(machine, context, params = {}) {
  if(params.overwrite) {
    machine.internal.passkeyOptionsPromise = undefined;
  }
  try {
    machine.internal.passkeyOptionsPromise ||= invokeTelegramManager('appAccountManager', 'getPasskeyLoginOptions', [], context);
    const [dcId, options] = await machine.internal.passkeyOptionsPromise;
    machine.internal.passkeyInitDcId = dcId || undefined;
    const requestOptionsJson = options?.options?.data || '';
    return machine.setStep({
      kind: AuthStepKind.PASSKEY,
      requestOptionsJson
    });
  } catch(error) {
    machine.internal.passkeyOptionsPromise = undefined;
    return machine.setStep({
      kind: AuthStepKind.PASSKEY,
      requestOptionsJson: '',
      error: mapTelegramAuthError(error)
    });
  }
}

export async function submitPasskeyStep(machine, context, payload = {}, transitions) {
  const credential = payload.credential;
  if(!credential) {
    return machine.setStep({
      ...machine.currentStep,
      error: Object.freeze({kind: AuthErrorKind.PASSKEY_ERROR})
    });
  }
  try {
    const userIds = await AccountController.getUserIds();
    const inputPasskeyCredential = getInputPasskeyCredential(credential);
    const [dcId, userId] = inputPasskeyCredential.response.user_handle
      .split(':')
      .map((value) => parseInt(value, 10));
    const existingIndex = userIds.indexOf(userId);
    if(existingIndex !== -1) {
      return machine.setStep({
        ...machine.currentStep,
        error: Object.freeze({
          kind: AuthErrorKind.ACCOUNT_ALREADY_LOGGED_IN,
          accountNumber: existingIndex + 1
        })
      });
    }
    await invokeTelegramManager('appAccountManager', 'setPasskeyLoginBaseDcId', [dcId], context);
    const passkeyInitDcId = machine.internal.passkeyInitDcId;
    await invokeTelegramManager(
      'appAccountManager',
      'finishPasskeyLogin',
      [inputPasskeyCredential, passkeyInitDcId === dcId ? undefined : passkeyInitDcId],
      context
    );
    return machine.setAuthenticated(userId);
  } catch(error) {
    if(String(error?.type) === 'SESSION_PASSWORD_NEEDED') {
      return transitions.startPassword();
    }
    machine.internal.passkeyOptionsPromise = undefined;
    return machine.setStep({
      ...machine.currentStep,
      error: mapTelegramAuthError(error)
    });
  }
}
