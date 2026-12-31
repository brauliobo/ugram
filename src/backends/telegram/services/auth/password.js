import {AuthAction, AuthErrorKind, AuthStepKind} from '@backend/contract/auth';
import {invokeTelegramManager} from '../../transport';
import {mapTelegramAuthError} from './errors';
import {createEmailRecoveryCodeStep} from './code';

const SRP_REFRESH_INTERVAL_MS = 10000;

export async function startPasswordStep(machine, context) {
  void invokeTelegramManager('appStateManager', 'pushToState', ['authState', {_: 'authStatePassword'}], context)
    .catch(() => {});

  const fetchState = async() => {
    try {
      const nextState = await invokeTelegramManager('passwordManager', 'getState', [], context);
      if(!machine.isCurrentKind(AuthStepKind.PASSWORD)) return;
      machine.internal.passwordState = nextState;
      const nextHint = nextState?.hint || '';
      if(machine.currentStep.hint !== nextHint || machine.currentStep.loading) {
        machine.setStep({
          ...machine.currentStep,
          hint: nextHint,
          loading: false
        });
      }
    } catch {
      if(machine.isCurrentKind(AuthStepKind.PASSWORD) && machine.currentStep.loading) {
        machine.setStep({...machine.currentStep, loading: false});
      }
    }
  };

  machine.internal.passwordState = undefined;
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
      void fetchState();
    }, SRP_REFRESH_INTERVAL_MS);
    return () => clearInterval(id);
  });

  await fetchState();
  return machine.isCurrentKind(AuthStepKind.PASSWORD) ? machine.currentStep : step;
}

export async function submitPasswordStep(machine, context, payload = {}) {
  const password = payload.password ?? '';
  if(!password.length) {
    return machine.setStep({
      ...machine.currentStep,
      error: Object.freeze({kind: AuthErrorKind.INVALID_PASSWORD})
    });
  }
  if(!machine.internal.passwordState) {
    try {
      machine.internal.passwordState = await invokeTelegramManager('passwordManager', 'getState', [], context);
    } catch(error) {
      return machine.setStep({...machine.currentStep, error: mapTelegramAuthError(error)});
    }
  }
  try {
    const response = await invokeTelegramManager('passwordManager', 'check', [password, machine.internal.passwordState], context);
    if(response?._ === 'auth.authorization') {
      machine.internal.passwordState = undefined;
      return machine.setAuthenticated(response.user?.id);
    }
    return machine.setStep({...machine.currentStep, error: mapTelegramAuthError(response?._)});
  } catch(error) {
    // Refresh SRP state after an invalid password so the next attempt uses a fresh salt/srp_id
    void invokeTelegramManager('passwordManager', 'getState', [], context)
      .then((nextState) => {
        if(!machine.isCurrentKind(AuthStepKind.PASSWORD)) return;
        machine.internal.passwordState = nextState;
        const nextHint = nextState?.hint || '';
        if(machine.currentStep.hint !== nextHint) {
          machine.setStep({...machine.currentStep, hint: nextHint});
        }
      })
      .catch(() => {});
    return machine.setStep({
      ...machine.currentStep,
      error: Object.freeze({kind: AuthErrorKind.INVALID_PASSWORD})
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
