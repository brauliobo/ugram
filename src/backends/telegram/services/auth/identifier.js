import {AuthMethod, AuthStepKind} from '@backend/contract/auth';
import {invokeTelegramManager} from '../../transport';
import {mapTelegramAuthError} from './errors';
import {createCodeStepFromSentCode} from './code';

export async function startIdentifierStep(machine, context) {
  void invokeTelegramManager('appStateManager', 'pushToState', ['authState', {_: 'authStateSignIn'}], context)
    .catch(() => {});

  const step = machine.setStep({
    kind: AuthStepKind.IDENTIFIER,
    inputKind: 'phone',
    defaultCountryIso2: undefined,
    availableMethods: [AuthMethod.QR, AuthMethod.PASSKEY]
  });

  void invokeTelegramManager('appAccountManager', 'prepareSignIn', [], context)
    .then((nearest) => {
      if(!machine.isCurrentKind(AuthStepKind.IDENTIFIER)) return;
      if(nearest?.country && machine.currentStep.defaultCountryIso2 !== nearest.country) {
        machine.setStep({...machine.currentStep, defaultCountryIso2: nearest.country});
      }
    })
    .catch(() => {
      // Non-fatal: country input works without GeoIP hint
    });

  return step;
}

export async function submitIdentifierStep(machine, context, payload = {}) {
  const phoneNumber = payload.phone ?? payload.identifier ?? '';
  try {
    const sentCode = await invokeTelegramManager('appAccountManager', 'sendSignInCode', [phoneNumber], context);
    if(sentCode?._ === 'auth.sentCodeSuccess' && sentCode.authorization?._ === 'auth.authorization') {
      return machine.setAuthenticated(sentCode.authorization.user?.id);
    }
    const withPhone = sentCode && !sentCode.phone_number ?
      Object.assign({}, sentCode, {phone_number: phoneNumber}) :
      sentCode;
    return createCodeStepFromSentCode(machine, context, withPhone);
  } catch(error) {
    return machine.setStep({
      ...machine.currentStep,
      error: mapTelegramAuthError(error)
    });
  }
}
