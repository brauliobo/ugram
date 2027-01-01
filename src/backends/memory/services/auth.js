import {AuthAction, AuthErrorKind, AuthStepKind} from '@backend/contract/auth';

export function createMemoryAuthService(store, options = {}) {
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
    userId: store.myId
  });

  let currentStep = options.authenticated ? makeAuthenticatedStep() : makeIdentifierStep();

  const emit = (nextStep) => {
    currentStep = nextStep;
    for(const listener of [...subscribers]) {
      listener(currentStep);
    }
    return currentStep;
  };

  return Object.freeze({
    async getStep() {
      return currentStep;
    },
    async start() {
      if(options.authenticated) {
        return emit(makeAuthenticatedStep());
      }
      return emit(makeIdentifierStep());
    },
    async submit({payload} = {}) {
      if(currentStep.kind === AuthStepKind.IDENTIFIER) {
        const value = String(payload?.identifier ?? payload?.phone ?? '').trim();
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
    async requestAction({action} = {}) {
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
}
