import {AuthAction, AuthMethod, AuthStepKind} from '@backend/contract/auth';
import {startIdentifierStep, submitIdentifierStep} from './identifier';
import {
  createCodeStepFromSentCode,
  createEmailRecoveryCodeStep,
  handleCodeAction,
  submitCodeStep
} from './code';
import {handlePasswordAction, startPasswordStep, submitPasswordStep} from './password';
import {startQrStep} from './qr';
import {preparePasskeyOptions, startPasskeyStep, submitPasskeyStep} from './passkey';
import {startSignUpStep, submitSignUpStep} from './signup';
import {startTokenImportStep} from './token';

export const authBindings = Object.freeze({});

function createAuthMachine(context) {
  let stepCounter = 0;
  let currentStep = Object.freeze({
    stepId: 'tg-auth-0',
    kind: AuthStepKind.IDENTIFIER,
    inputKind: 'phone',
    availableMethods: [AuthMethod.QR, AuthMethod.PASSKEY]
  });
  const subscribers = new Set();
  let pollerFactory = null;
  let stopActivePoller = null;

  const stopPoller = () => {
    if(stopActivePoller) {
      stopActivePoller();
      stopActivePoller = null;
    }
  };

  const ensurePoller = () => {
    if(!stopActivePoller && pollerFactory && subscribers.size > 0) {
      stopActivePoller = pollerFactory();
    }
  };

  const notify = () => {
    for(const listener of [...subscribers]) {
      listener(currentStep);
    }
  };

  const machine = {
    internal: {},
    get currentStep() {
      return currentStep;
    },
    isCurrentKind(kind) {
      return currentStep.kind === kind;
    },
    setPoller(factory) {
      stopPoller();
      pollerFactory = factory;
      ensurePoller();
    },
    clearPoller() {
      pollerFactory = null;
      stopPoller();
    },
    setStep(fields) {
      const kindChanged = fields.kind !== currentStep.kind;
      if(kindChanged) {
        machine.clearPoller();
      }
      currentStep = Object.freeze({
        ...fields,
        stepId: `tg-auth-${++stepCounter}`
      });
      notify();
      return currentStep;
    },
    setAuthenticated(userId) {
      machine.clearPoller();
      currentStep = Object.freeze({
        stepId: `tg-auth-${++stepCounter}`,
        kind: AuthStepKind.AUTHENTICATED,
        userId
      });
      notify();
      return currentStep;
    },
    subscribe(listener) {
      subscribers.add(listener);
      ensurePoller();
      return () => {
        subscribers.delete(listener);
        if(subscribers.size === 0) {
          stopPoller();
        }
      };
    }
  };

  const transitions = {
    startIdentifier: () => startIdentifierStep(machine, context),
    startPassword: () => startPasswordStep(machine, context),
    startQr: () => startQrStep(machine, context, transitions),
    startSignUp: (authCode) => startSignUpStep(machine, context, authCode),
    startPasskey: (params) => startPasskeyStep(machine, context, params),
    startToken: (tokenData) => startTokenImportStep(machine, context, tokenData, transitions)
  };

  function hydrateFromAuthState(authState) {
    switch(authState?._) {
      case 'authStateSignIn':
        return transitions.startIdentifier();
      case 'authStateSignQr':
        return transitions.startQr();
      case 'authStateAuthCode':
        return createCodeStepFromSentCode(machine, context, authState.sentCode);
      case 'authStatePassword':
        return transitions.startPassword();
      case 'authStateSignUp':
        return transitions.startSignUp(authState.authCode);
      case 'authStateSignImport':
        return transitions.startToken(authState.data);
      case 'authStateSignedIn':
        return machine.setAuthenticated();
      default:
        return transitions.startIdentifier();
    }
  }

  return Object.freeze({
    async getStep() {
      return currentStep;
    },
    async start({method, params} = {}) {
      if(params?.authState) {
        return hydrateFromAuthState(params.authState);
      }
      switch(method) {
        case AuthMethod.IDENTIFIER:
        case AuthMethod.PHONE:
          return transitions.startIdentifier();
        case AuthMethod.QR:
          return transitions.startQr();
        case AuthMethod.PASSKEY:
          return transitions.startPasskey(params);
        case AuthMethod.TOKEN:
          return transitions.startToken(params?.tokenData ?? params);
        case AuthMethod.PASSWORD:
          return transitions.startPassword();
        case AuthMethod.SIGNUP:
          return transitions.startSignUp(params?.authCode ?? params);
        case AuthMethod.EMAIL_RECOVER:
          return createEmailRecoveryCodeStep(machine, params?.emailPattern ?? params?.email_pattern ?? '');
        default:
          if(params?.sentCode) {
            return createCodeStepFromSentCode(machine, context, params.sentCode);
          }
          return transitions.startIdentifier();
      }
    },
    async submit({payload} = {}) {
      switch(currentStep.kind) {
        case AuthStepKind.IDENTIFIER:
          if(payload?.passkeyCredential || payload?.credential) {
            return submitPasskeyStep(machine, context, payload, transitions);
          }
          return submitIdentifierStep(machine, context, payload);
        case AuthStepKind.QR:
          if(payload?.passkeyCredential || payload?.credential) {
            return submitPasskeyStep(machine, context, payload, transitions);
          }
          return currentStep;
        case AuthStepKind.CODE:
          return submitCodeStep(machine, context, payload, transitions);
        case AuthStepKind.PASSWORD:
          return submitPasswordStep(machine, context, payload);
        case AuthStepKind.PASSKEY:
          return submitPasskeyStep(machine, context, payload, transitions);
        case AuthStepKind.SIGNUP:
          return submitSignUpStep(machine, context, payload);
        default:
          return currentStep;
      }
    },
    async requestAction({action, payload} = {}) {
      switch(currentStep.kind) {
        case AuthStepKind.IDENTIFIER:
          if(action === AuthAction.PREPARE_PASSKEY) {
            return preparePasskeyOptions(machine, context, payload);
          }
          return currentStep;
        case AuthStepKind.QR:
          if(action === AuthAction.PREPARE_PASSKEY) {
            return preparePasskeyOptions(machine, context, payload);
          }
          if(action === AuthAction.CANCEL) {
            return transitions.startIdentifier();
          }
          return currentStep;
        case AuthStepKind.CODE:
          return handleCodeAction(machine, context, action, transitions);
        case AuthStepKind.PASSWORD:
          return handlePasswordAction(machine, context, action, transitions);
        default:
          return currentStep;
      }
    },
    subscribe(listener) {
      return machine.subscribe(listener);
    }
  });
}

export function createAuthService(context = {}, machinesMap) {
  const map = machinesMap || defaultMachinesByAccount;
  const key = context.accountNumber ?? 1;
  let service = map.get(key);
  if(!service) {
    service = createAuthMachine(context);
    map.set(key, service);
  }
  return service;
}

const defaultMachinesByAccount = new Map();

export function resetTelegramAuthMachines() {
  defaultMachinesByAccount.clear();
}
