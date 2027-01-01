import {AuthAction, AuthErrorKind, AuthStepKind} from '@backend/contract/auth';
import {invokeTelegramManager} from '../../transport';
import {mapTelegramAuthError} from './errors';
import {createEmailRecoveryCodeStep} from './code';

const SRP_REFRESH_INTERVAL_MS = 10000;

export async function startPasswordStep(machine, context) {
  void invokeTelegramManager('appStateManager', 'pushToState', ['authState', {_: 'authStatePassword'}], context)
    .catch(() => {});

  const refreshPasswordState = () => {
    if(machine.internal.passwordStatePromise) {
      return machine.internal.passwordStatePromise;
    }
    const promise = invokeTelegramManager('passwordManager', 'getState', [], context)
      .then((nextState) => {
        if(!machine.isCurrentKind(AuthStepKind.PASSWORD)) return undefined;
        machine.internal.passwordState = nextState;
        const nextHint = nextState?.hint || '';
        if(machine.currentStep.hint !== nextHint || machine.currentStep.loading) {
          machine.setStep({
            ...machine.currentStep,
            hint: nextHint,
            loading: false
          });
        }
        return nextState;
      })
      .catch((error) => {
        if(machine.isCurrentKind(AuthStepKind.PASSWORD) && machine.currentStep.loading) {
          machine.setStep({...machine.currentStep, loading: false});
        }
        throw error;
      })
      .finally(() => {
        if(machine.internal.passwordStatePromise === promise) {
          machine.internal.passwordStatePromise = undefined;
        }
      });
    machine.internal.passwordStatePromise = promise;
    return promise;
  };

  machine.internal.passwordState = undefined;
  machine.internal.passwordStatePromise = undefined;
  machine.internal.refreshPasswordState = refreshPasswordState;
  const step = machine.setStep({
    kind: AuthStepKind.PASSWORD,
    hint: '',
    loading: true,
    canRecover: true,
    canResetAccount: true,
    actions: [AuthAction.RECOVER, AuthAction.DELETE_ACCOUNT]
  });

  machine.setPoller(() => {
    const id = setInterval(() => {
      void refreshPasswordState().catch(() => {});
    }, SRP_REFRESH_INTERVAL_MS);
    return () => clearInterval(id);
  });

  void refreshPasswordState().catch(() => {});
  return step;
}

export async function submitPasswordStep(machine, context, payload = {}) {
  const password = payload.password ?? '';
  if(!password.length) {
    return machine.setStep({
      ...machine.currentStep,
      error: Object.freeze({kind: AuthErrorKind.INVALID_PASSWORD})
    });
  }
  let state = machine.internal.passwordState;
  if(!state) {
    try {
      state = await machine.internal.refreshPasswordState();
    } catch(error) {
      return machine.setStep({...machine.currentStep, error: mapTelegramAuthError(error)});
    }
  }
  if(!state) {
    return machine.setStep({...machine.currentStep, error: Object.freeze({kind: AuthErrorKind.GENERIC})});
  }
  try {
    const response = await invokeTelegramManager('passwordManager', 'check', [password, state], context);
    if(response?._ === 'auth.authorization') {
      machine.internal.passwordState = undefined;
      return machine.setAuthenticated(response.user?.id);
    }
    return machine.setStep({...machine.currentStep, error: mapTelegramAuthError(response?._)});
  } catch(error) {
    const rawType = String(error?.type || '');
    if(rawType === 'PASSWORD_HASH_INVALID' || rawType === 'SRP_ID_INVALID' || rawType === 'SRP_PASSWORD_CHANGED') {
      // Discard the consumed or invalidated SRP challenge and fetch fresh numbers immediately.
      machine.internal.passwordState = undefined;
      void machine.internal.refreshPasswordState().catch(() => {});
    }
    return machine.setStep({
      ...machine.currentStep,
      error: mapTelegramAuthError(error)
    });
  }
}

export async function handlePasswordAction(machine, context, action, transitions) {
  if(action === AuthAction.RECOVER) {
    try {
      const response = await invokeTelegramManager('passwordManager', 'requestRecovery', [], context);
      return createEmailRecoveryCodeStep(machine, response?.email_pattern || '');
    } catch(error) {
      return machine.setStep({...machine.currentStep, error: mapTelegramAuthError(error)});
    }
  }

  if(action === AuthAction.DELETE_ACCOUNT) {
    try {
      await invokeTelegramManager('appAccountManager', 'deleteAccount', ['Forgot password'], context);
      return transitions.startIdentifier();
    } catch(error) {
      return machine.setStep({...machine.currentStep, error: mapTelegramAuthError(error)});
    }
  }

  return machine.currentStep;
}
