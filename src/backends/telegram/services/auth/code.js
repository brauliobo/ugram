import {AuthAction, AuthCodeDelivery, AuthErrorKind, AuthStepKind} from '@backend/contract/auth';
import tsNow from '@helpers/tsNow';
import {emailVerificationCode} from '../../model/input/misc';
import {invokeTelegramManager} from '../../transport';
import {mapTelegramAuthError} from './errors';

export function mapDelivery(type) {
  switch(type?._) {
    case 'auth.sentCodeTypeSms':
    case 'auth.sentCodeTypeFirebaseSms':
    case 'auth.sentCodeTypeSmsWord':
    case 'auth.sentCodeTypeSmsPhrase':
      return AuthCodeDelivery.SMS;
    case 'auth.sentCodeTypeApp':
      return AuthCodeDelivery.APP;
    case 'auth.sentCodeTypeCall':
    case 'auth.sentCodeTypeFlashCall':
    case 'auth.sentCodeTypeMissedCall':
      return AuthCodeDelivery.CALL;
    case 'auth.sentCodeTypeEmailCode':
      return AuthCodeDelivery.EMAIL;
    case 'auth.sentCodeTypeFragmentSms':
      return AuthCodeDelivery.EXTERNAL_LINK;
    default:
      return AuthCodeDelivery.UNKNOWN;
  }
}

export function createCodeStepFromSentCode(machine, context, sentCode, {missingCodeReported = false, error} = {}) {
  if(sentCode._ === 'auth.sentCodePaymentRequired') {
    const {phone_number, phone_code_hash, premium_days, currency, amount} = sentCode;
    machine.internal.sentCode = sentCode;
    machine.internal.isPasswordRecovery = false;
    return machine.setStep({
      kind: AuthStepKind.PAYMENT,
      amount,
      currency,
      days: premium_days,
      supportEmail: sentCode.support_email_address,
      supportSubject: sentCode.support_email_subject,
      invoice: {
        _: 'inputInvoicePremiumAuthCode',
        purpose: {_: 'inputStorePaymentAuthCode', pFlags: {}, phone_number, phone_code_hash, premium_days, currency, amount}
      },
      actions: [AuthAction.CANCEL]
    });
  }
  const type = sentCode?.type || {};
  const delivery = mapDelivery(type);
  const length = 'length' in type && type.length ? type.length : 6;
  const timeout = Number(sentCode?.timeout) || 0;
  const resendAt = timeout > 0 ? tsNow(true) + timeout : 0;
  const actions = [AuthAction.CANCEL];
  if(sentCode?.next_type) {
    actions.push(AuthAction.RESEND);
  } else if(!missingCodeReported) {
    actions.push(AuthAction.REPORT_MISSING);
  }
  if(delivery === AuthCodeDelivery.EMAIL && (type.reset_pending_date != null || type.reset_available_period != null)) {
    actions.push(AuthAction.RESET_EMAIL);
  }

  machine.internal.sentCode = sentCode;
  machine.internal.missingCodeReported = missingCodeReported;
  machine.internal.isPasswordRecovery = false;

  void invokeTelegramManager('appStateManager', 'pushToState', ['authState', {_: 'authStateAuthCode', sentCode}], context)
    .catch(() => {});

  return machine.setStep({
    kind: AuthStepKind.CODE,
    targetDisplay: sentCode?.phone_number || '',
    length,
    delivery,
    ...(delivery === AuthCodeDelivery.UNKNOWN && {deliveryLabel: type?._ || 'unknown'}),
    deliveryUrl: delivery === AuthCodeDelivery.EXTERNAL_LINK ? type.url : undefined,
    emailPattern: delivery === AuthCodeDelivery.EMAIL ? type.email_pattern : undefined,
    resendAt,
    canResend: Boolean(sentCode?.next_type),
    missingCodeReported,
    resetPendingAt: type.reset_pending_date ?? undefined,
    resetAvailablePeriod: type.reset_available_period ?? undefined,
    actions,
    ...(error ? {error} : {})
  });
}

export function createEmailRecoveryCodeStep(machine, emailPattern, error) {
  machine.internal.isPasswordRecovery = true;
  machine.internal.recoveryEmailPattern = emailPattern;
  return machine.setStep({
    kind: AuthStepKind.CODE,
    isPasswordRecovery: true,
    targetDisplay: '',
    length: 6,
    delivery: AuthCodeDelivery.EMAIL,
    emailPattern,
    actions: [AuthAction.BACK_TO_PASSWORD],
    ...(error ? {error} : {})
  });
}

export async function checkLoginPayment(machine, context, {formId}) {
  const {phone_number, phone_code_hash} = machine.internal.sentCode;
  const step = machine.currentStep;
  try {
    const next = await invokeTelegramManager('appAccountManager', 'checkPaidAuth', [phone_number, phone_code_hash, formId], context);
    if(machine.currentStep !== step) return machine.currentStep;
    if(next._ === 'auth.sentCodeSuccess') return machine.setAuthenticated(next.authorization.user.id);
    return createCodeStepFromSentCode(machine, context, {...next, phone_number});
  } catch(error) {
    if(machine.currentStep !== step) return machine.currentStep;
    return machine.setStep({...step, error: mapTelegramAuthError(error)});
  }
}

export async function submitCodeStep(machine, context, payload = {}, transitions) {
  const code = payload.code ?? '';
  if(machine.internal.isPasswordRecovery) {
    const step = machine.currentStep;
    try {
      await invokeTelegramManager('appAccountManager', 'checkRecoveryPassword', [code], context);
      if(machine.currentStep !== step) return machine.currentStep;
      await invokeTelegramManager('passwordManager', 'confirmPasswordResetEmail', [code], context);
      return machine.setAuthenticated();
    } catch(error) {
      return createEmailRecoveryCodeStep(machine, machine.internal.recoveryEmailPattern, mapTelegramAuthError(error));
    }
  }

  const current = machine.internal.sentCode;
  if(!current) {
    return machine.setStep({...machine.currentStep, error: Object.freeze({kind: AuthErrorKind.GENERIC})});
  }
  try {
    const proof = current.type?._ === 'auth.sentCodeTypeEmailCode' ?
      {email_verification: emailVerificationCode(code)} :
      {phone_code: code};
    const response = await invokeTelegramManager('appAccountManager', 'signIn', [{
      phone_number: current.phone_number,
      phone_code_hash: current.phone_code_hash,
      ...proof
    }], context);
    if(response?._ === 'auth.authorization') {
      return machine.setAuthenticated(response.user?.id);
    }
    if(response?._ === 'auth.authorizationSignUpRequired') {
      return transitions.startSignUp({
        phone_number: current.phone_number,
        phone_code_hash: current.phone_code_hash
      });
    }
    return machine.setStep({...machine.currentStep, error: mapTelegramAuthError(response?._)});
  } catch(error) {
    if(String(error?.type) === 'SESSION_PASSWORD_NEEDED') {
      return transitions.startPassword();
    }
    return machine.setStep({...machine.currentStep, error: mapTelegramAuthError(error)});
  }
}

export async function handleCodeAction(machine, context, action, transitions) {
  if(action === AuthAction.BACK_TO_PASSWORD) {
    return transitions.startPassword();
  }
  const current = machine.internal.sentCode;
  if(!current) return machine.currentStep;

  if(action === AuthAction.CANCEL) {
    try {
      await invokeTelegramManager('appAccountManager', 'cancelSignInCode', [current.phone_number, current.phone_code_hash], context);
    } catch {
      // Leaving the code step must not strand the auth flow
    }
    return transitions.startIdentifier();
  }

  if(action === AuthAction.RESEND) {
    try {
      const nextCode = await invokeTelegramManager('appAccountManager', 'resendSignInCode', [current.phone_number, current.phone_code_hash], context);
      if(nextCode?._ === 'auth.sentCodeSuccess' && nextCode.authorization?._ === 'auth.authorization') {
        return machine.setAuthenticated(nextCode.authorization.user?.id);
      }
      if(nextCode?._ !== 'auth.sentCode' && nextCode?._ !== 'auth.sentCodePaymentRequired') {
        return machine.setStep({...machine.currentStep, error: mapTelegramAuthError(nextCode?._)});
      }
      const withPhone = nextCode.phone_number ? nextCode : Object.assign({}, nextCode, {phone_number: current.phone_number});
      return createCodeStepFromSentCode(machine, context, withPhone, {missingCodeReported: false});
    } catch(error) {
      const mapped = mapTelegramAuthError(error);
      const nextStep = {...machine.currentStep, error: mapped};
      if(mapped.kind === AuthErrorKind.FLOOD_WAIT && mapped.waitTime) {
        nextStep.resendAt = tsNow(true) + mapped.waitTime;
      }
      return machine.setStep(nextStep);
    }
  }

  if(action === AuthAction.REPORT_MISSING) {
    try {
      await invokeTelegramManager('appAccountManager', 'reportMissingSignInCode', [current.phone_number, current.phone_code_hash], context);
      return createCodeStepFromSentCode(machine, context, current, {missingCodeReported: true});
    } catch(error) {
      return machine.setStep({...machine.currentStep, error: mapTelegramAuthError(error)});
    }
  }

  if(action === AuthAction.RESET_EMAIL) {
    try {
      const nextCode = await invokeTelegramManager('appAccountManager', 'resetLoginEmail', [current.phone_number, current.phone_code_hash], context);
      if(nextCode?._ !== 'auth.sentCode') {
        return machine.setStep({...machine.currentStep, error: Object.freeze({kind: AuthErrorKind.GENERIC})});
      }
      const withPhone = nextCode.phone_number ? nextCode : Object.assign({}, nextCode, {phone_number: current.phone_number});
      return createCodeStepFromSentCode(machine, context, withPhone, {missingCodeReported: false});
    } catch(error) {
      return machine.setStep({...machine.currentStep, error: mapTelegramAuthError(error)});
    }
  }

  return machine.currentStep;
}
