import {AuthAction, AuthErrorKind, AuthStepKind} from '@backend/contract/auth';

export function createMemoryAuth(userId, options = {}) {
  const expectedIdentifier = options.expectedIdentifier ?? 'alice@memory.net';
  const expectedPassword = options.expectedPassword ?? 'memory-secret';
  const hint = options.hint ?? 'memory hint';
  const inputKind = options.inputKind ?? 'username';

  let stepCounter = 0;
  const subscribers = new Set();

  const makeIdentifierStep = (error) => Object.freeze({
    stepId: `mem-auth-${++stepCounter}`,
    kind: AuthStepKind.IDENTIFIER,
    inputKind,
    availableMethods: [],
    ...(error ? {error} : {})
  });

  const makePasswordStep = (error) => Object.freeze({
    stepId: `mem-auth-${++stepCounter}`,
    kind: AuthStepKind.PASSWORD,
    hint,
    loading: false,
    canRecover: false,
    canResetAccount: false,
    actions: [AuthAction.CANCEL],
    ...(error ? {error} : {})
  });

  const makeAuthenticatedStep = () => Object.freeze({
    stepId: `mem-auth-${++stepCounter}`,
    kind: AuthStepKind.AUTHENTICATED,
    userId
  });

  let currentStep = options.authenticated ? makeAuthenticatedStep() : makeIdentifierStep();

  const emit = (nextStep) => {
    currentStep = nextStep;
    for(const listener of [...subscribers]) {
      listener(currentStep);
    }
    return currentStep;
  };

  const service = Object.freeze({
    async getStep() {
      return currentStep;
    },
    async start() {
      if(currentStep.kind === AuthStepKind.AUTHENTICATED) {
        return emit(makeAuthenticatedStep());
      }
      return emit(makeIdentifierStep());
    },
    async submit({stepId, payload}) {
      if(stepId !== currentStep.stepId) return currentStep;
      if(currentStep.kind === AuthStepKind.IDENTIFIER) {
        const value = String(payload?.identifier ?? '').trim();
        if(!value || value !== expectedIdentifier) {
          return emit(makeIdentifierStep(Object.freeze({kind: AuthErrorKind.INVALID_IDENTIFIER})));
        }
        return emit(makePasswordStep());
      }
      if(currentStep.kind === AuthStepKind.PASSWORD) {
        const pw = String(payload?.password ?? '');
        if(!pw || pw !== expectedPassword) {
          return emit(makePasswordStep(Object.freeze({kind: AuthErrorKind.INVALID_PASSWORD})));
        }
        return emit(makeAuthenticatedStep());
      }
      return currentStep;
    },
    async requestAction({stepId, action}) {
      if(stepId !== currentStep.stepId) return currentStep;
      if(action === AuthAction.CANCEL) {
        return emit(makeIdentifierStep());
      }
      if(action === AuthAction.PREPARE_PASSKEY) {
        return currentStep;
      }
      return currentStep;
    },
    subscribe(listener) {
      subscribers.add(listener);
      return () => {
        subscribers.delete(listener);
      };
    }
  });

  return {service, logOut: () => emit(makeIdentifierStep())};
}
