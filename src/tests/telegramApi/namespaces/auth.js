import {randomBytes} from 'node:crypto';
import {
  HOME_DC, RELYING_PARTY, authKeyIdOf, authorization, digits, emailCodeType, loginToken, sendCode, sentCode,
  sessionOfLoginToken, signIn, unixTime, userByPhone, verifyPasskey
} from '../world/login';
import {checkPassword} from '../world/srp';

const app = {_: 'auth.sentCodeTypeApp', length: 5};
const sms = {_: 'auth.sentCodeTypeSms', length: 5};

function passwordOwner({world, session, error}) {
  const user = world.users.get(session.userId ?? session.passwordFor);
  if(!user) {
    throw error('AUTH_KEY_UNREGISTERED');
  }
  return user;
}

function logIn(user, {world, session}) {
  session.userId = user.id;
  return authorization(world, user.id);
}

export default {
  'auth.initPasskeyLogin'(params, {session}) {
    session.passkeyChallenge = randomBytes(32).toString('base64url');
    const publicKey = {challenge: session.passkeyChallenge, rpId: RELYING_PARTY, userVerification: 'preferred'};
    return {_: 'auth.passkeyLoginOptions', options: {_: 'dataJSON', data: JSON.stringify({publicKey})}};
  },

  'auth.finishPasskeyLogin'({credential, from_auth_key_id}, context) {
    const {server, world, session, error} = context;
    const user = [...world.users.values()].find((user) => user.passkey?.id === credential.id);
    if(!user) {
      throw error('PASSKEY_CREDENTIAL_NOT_FOUND');
    }
    const challengeSession = from_auth_key_id ?
      [...server.sessions.values()].find((other) => authKeyIdOf(other.authKey) === String(from_auth_key_id)) :
      session;
    verifyPasskey(user, challengeSession, credential.response, error);
    return signIn(user, context);
  },

  'auth.sendCode'({phone_number}, context) {
    const {server, world, request, error} = context;
    const phone = digits(phone_number);
    if(phone.length < 5) {
      throw error('PHONE_NUMBER_INVALID');
    }

    const user = userByPhone(world, phone);
    if(user?.dcId && user.dcId !== request.dcId) {
      throw error(`PHONE_MIGRATE_${user.dcId}`);
    }
    if(user?.loginFee) {
      const hash = randomBytes(9).toString('hex');
      context.session.loginPayment = {phone, hash, userId: user.id, ...user.loginFee};
      return {
        _: 'auth.sentCodePaymentRequired', store_product: 'weekly', phone_code_hash: hash,
        support_email_address: 'help@example.com', support_email_subject: 'SMS fee',
        premium_days: 7, currency: 'USD', amount: user.loginFee.amount
      };
    }
    if(user?.immediateSignIn) {
      return {_: 'auth.sentCodeSuccess', authorization: signIn(user, context)};
    }
    if(user?.fragmentSmsUrl) {
      return sendCode(server, phone, {_: 'auth.sentCodeTypeFragmentSms', url: user.fragmentSmsUrl, length: 5});
    }
    if(user?.loginEmail) {
      return sendCode(server, phone, emailCodeType(user.loginEmail));
    }
    return user ? sendCode(server, phone, app, 'auth.codeTypeSms') : sendCode(server, phone, sms);
  },

  'auth.checkPaidAuth'({phone_number, phone_code_hash, form_id}, {session, server, error}) {
    const payment = session.loginPayment;
    if(!payment?.paid || payment.hash !== phone_code_hash || payment.phone !== digits(phone_number) ||
      String(payment.formId) !== String(form_id)) throw error('PHONE_CODE_EXPIRED');
    delete session.loginPayment;
    return sendCode(server, payment.phone, sms);
  },

  'auth.resendCode'({phone_number, phone_code_hash}, {server, error}) {
    if(!sentCode(server, phone_number, phone_code_hash, error).nextType) {
      throw error('SEND_CODE_UNAVAILABLE');
    }
    return sendCode(server, digits(phone_number), sms);
  },

  'auth.cancelCode'({phone_number, phone_code_hash}, {server, error, session}) {
    if(session.loginPayment?.hash === phone_code_hash) {
      delete session.loginPayment;
      return true;
    }
    sentCode(server, phone_number, phone_code_hash, error);
    server.codes.delete(digits(phone_number));
    return true;
  },

  'auth.reportMissingCode'({phone_number, phone_code_hash}, {server, error}) {
    sentCode(server, phone_number, phone_code_hash, error);
    return true;
  },

  'auth.resetLoginEmail'({phone_number, phone_code_hash}, {server, world, error}) {
    const sent = sentCode(server, phone_number, phone_code_hash, error);
    const user = userByPhone(world, digits(phone_number));
    const {loginEmail} = user;
    if(loginEmail.resetAt > unixTime()) {
      throw error('TASK_ALREADY_EXISTS');
    }

    loginEmail.resetAt ??= unixTime() + loginEmail.resetPeriod;
    if(loginEmail.resetAt > unixTime()) {
      sent.type = emailCodeType(loginEmail, loginEmail.resetAt);
      return {_: 'auth.sentCode', pFlags: {}, type: sent.type, phone_code_hash: sent.hash};
    }

    user.loginEmail = undefined;
    return sendCode(server, digits(phone_number), sms);
  },

  'auth.signIn'({phone_number, phone_code_hash, phone_code, email_verification}, context) {
    const {server, world, error} = context;
    const sent = sentCode(server, phone_number, phone_code_hash, error);
    // A code that went to the login email is proven with `email_verification`.
    const code = sent.type._ === 'auth.sentCodeTypeEmailCode' ? email_verification?.code : phone_code;
    if(!code) {
      throw error('PHONE_CODE_EMPTY');
    }
    if(code !== sent.code) {
      throw error('PHONE_CODE_INVALID');
    }

    const user = userByPhone(world, digits(phone_number));
    if(!user) {
      sent.verified = true;
      return {_: 'auth.authorizationSignUpRequired', pFlags: {}};
    }

    server.codes.delete(digits(phone_number));
    return signIn(user, context);
  },

  'auth.signUp'({phone_number, phone_code_hash, first_name, last_name}, context) {
    const {server, world, error} = context;
    const phone = digits(phone_number);
    if(!sentCode(server, phone_number, phone_code_hash, error).verified) {
      throw error('PHONE_CODE_EMPTY');
    }
    if(!first_name.trim()) {
      throw error('FIRSTNAME_INVALID');
    }
    if(userByPhone(world, phone)) {
      throw error('PHONE_NUMBER_OCCUPIED');
    }

    server.codes.delete(phone);
    return logIn(world.addUser({firstName: first_name, lastName: last_name || undefined, phone}), context);
  },

  'auth.checkPassword'({password}, context) {
    const user = passwordOwner(context);
    checkPassword(context.session, user.password, password, context.error);
    return logIn(user, context);
  },

  'auth.requestPasswordRecovery'(params, context) {
    const {password} = passwordOwner(context);
    if(!password.email) {
      throw context.error('PASSWORD_RECOVERY_NA');
    }
    context.session.recoveryCode = '123456';
    return {_: 'auth.passwordRecovery', email_pattern: password.email};
  },

  'auth.checkRecoveryPassword'({code}, context) {
    passwordOwner(context);
    if(code !== context.session.recoveryCode) throw context.error('CODE_INVALID');
    return true;
  },

  'auth.recoverPassword'({code}, context) {
    const user = passwordOwner(context);
    if(code !== context.session.recoveryCode) {
      throw context.error('CODE_INVALID');
    }
    user.password = undefined;
    return logIn(user, context);
  },

  'auth.exportLoginToken'(params, context) {
    const {server, world, session, request} = context;
    const user = world.users.get(session.scannedBy);
    if(!user) {
      return loginToken(server, session);
    }
    if((user.dcId ?? HOME_DC) !== request.dcId) {
      return {_: 'auth.loginTokenMigrateTo', dc_id: user.dcId, token: session.loginToken.token};
    }
    return {_: 'auth.loginTokenSuccess', authorization: signIn(user, context)};
  },

  'auth.importLoginToken'({token}, context) {
    const {server, world, request, error} = context;
    const scanned = sessionOfLoginToken(server, token);
    if(!scanned?.scannedBy) {
      throw error('AUTH_TOKEN_INVALID');
    }
    const user = world.users.get(scanned.scannedBy);
    if((user.dcId ?? HOME_DC) !== request.dcId) {
      throw error('AUTH_TOKEN_INVALID');
    }
    return {_: 'auth.loginTokenSuccess', authorization: signIn(user, context)};
  },

  'auth.importWebTokenAuthorization'({web_auth_token}, context) {
    const user = [...context.world.users.values()].find((user) => user.webToken === web_auth_token);
    if(!user) {
      throw context.error('AUTH_TOKEN_INVALID');
    }
    return signIn(user, context);
  },

  'auth.logOut'(params, {session}) {
    session.userId = undefined;
    return {_: 'auth.loggedOut', pFlags: {}};
  }
};
