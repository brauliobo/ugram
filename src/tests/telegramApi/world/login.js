/**
 * Signing in, as far as the server goes. A user may carry `password` (see `srp.js`),
 * `loginEmail`, `passkey`, `webToken` and `dcId`, the data centre their account lives on.
 */
import {createHash, randomBytes, verify} from 'node:crypto';

export const HOME_DC = 2;
/** The origin of the tests' pages is `localhost`, so that is the passkeys' relying party. */
export const RELYING_PARTY = 'localhost';

export const digits = (phone) => phone.replace(/\D/g, '');
export const unixTime = () => Math.floor(Date.now() / 1000);
export const userByPhone = (world, phone) => [...world.users.values()].find((user) => user.phone === phone);

export function authorization(world, userId) {
  return {_: 'auth.authorization', pFlags: {}, user: world.userView(userId, userId)};
}

/** The last factor was proven: log the session in, or ask for the two-step password. */
export function signIn(user, {world, session, error}) {
  if(user.password) {
    session.passwordFor = user.id;
    throw error('SESSION_PASSWORD_NEEDED');
  }

  session.userId = user.id;
  return authorization(world, user.id);
}

export function emailCodeType(loginEmail, pendingDate) {
  return {
    _: 'auth.sentCodeTypeEmailCode',
    pFlags: {},
    email_pattern: loginEmail.pattern,
    length: 5,
    reset_available_period: loginEmail.resetPeriod,
    ...(pendingDate && {reset_pending_date: pendingDate})
  };
}

/** Sends a code: remembers it for the phone and describes where it went. */
export function sendCode(server, phone, type, nextType) {
  const hash = randomBytes(9).toString('hex');
  server.codes.set(phone, {code: '12345', hash, type, nextType});
  return {
    _: 'auth.sentCode',
    pFlags: {},
    type,
    phone_code_hash: hash,
    ...(nextType && {next_type: {_: nextType}})
  };
}

export function sentCode(server, phoneNumber, phoneCodeHash, error) {
  const sent = server.codes.get(digits(phoneNumber));
  if(sent?.hash !== phoneCodeHash) {
    throw error('PHONE_CODE_EXPIRED');
  }
  return sent;
}

/** The QR login token of a session; a new one once the last has expired. */
export function loginToken(server, session) {
  if(!(session.loginToken?.expires > unixTime())) {
    session.loginToken = {token: new Uint8Array(randomBytes(32)), expires: unixTime() + (server.loginTokenLifetime ?? 30)};
  }
  return {_: 'auth.loginToken', ...session.loginToken};
}

/** `user`, signed in on another device, scans the QR code the app shows. */
export function scanLoginQr(server, user) {
  const session = [...server.sessions.values()].findLast((session) => session.loginToken);
  session.scannedBy = user.id;
}

export function sessionOfLoginToken(server, token) {
  return [...server.sessions.values()].find((session) => {
    return session.loginToken && Buffer.from(session.loginToken.token).equals(Buffer.from(token));
  });
}

const sha256 = (data) => createHash('sha256').update(data).digest();

export function authKeyIdOf(authKeyHex) {
  const tail = createHash('sha1').update(Buffer.from(authKeyHex, 'hex')).digest().subarray(-8);
  return BigInt.asIntN(64, BigInt(`0x${Buffer.from(tail).reverse().toString('hex')}`)).toString();
}

/** The relying party's checks of an assertion: w3.org/TR/webauthn-3/#sctn-verifying-assertion */
export function verifyPasskey(user, session, response, error) {
  const client = JSON.parse(response.client_data.data);
  const data = Buffer.from(response.authenticator_data);
  const signed = Buffer.concat([data, sha256(response.client_data.data)]);
  const userPresent = data[32] & 1;
  if(
    !session ||
    client.type !== 'webauthn.get' || client.challenge !== session.passkeyChallenge ||
    new URL(client.origin).hostname !== RELYING_PARTY || !data.subarray(0, 32).equals(sha256(RELYING_PARTY)) ||
    !userPresent || !verify('sha256', signed, user.passkey.publicKey, Buffer.from(response.signature))
  ) {
    throw error('PASSKEY_CREDENTIAL_NOT_FOUND');
  }
}
