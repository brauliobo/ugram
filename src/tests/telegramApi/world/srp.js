/** The server's half of the two-step password check: core.telegram.org/api/srp. */
import {createHash, pbkdf2Sync, randomBytes} from 'node:crypto';

/** The 2048-bit safe prime of core.telegram.org/mtproto/security_guidelines. */
export const PRIME_HEX = 'c71caeb9c6b1c9048e6c522f70f13f73980d40238e3e21c14934d037563d930f' +
  '48198a0aa7c14058229493d22530f4dbfa336f6e0ac925139543aed44cce7c37' +
  '20fd51f69458705ac68cd4fe6b6b13abdc9746512969328454f18faf8c595f64' +
  '2477fe96bb2a941d5bcd1d4ac8cc49880708fa9b378e3c4f3a9060bee67cf9a4' +
  'a4a695811051907e162753b56b0f6b410dba74d8a84b2a14b3144e0ef1284754' +
  'fd17ed950d5965b4b9dd46582db1178d169c6bc465b0d6ff9ca3928fef5b9ae4' +
  'e418fc15e83ebea0f87fa9ff5eed70050ded2849f47bf959d956850ce929851f' +
  '0d8115f635b105ee2e4e15d04b2454bf6f4fadf034b10403119cd8e3b92fcc5b';
const PRIME = BigInt(`0x${PRIME_HEX}`);
const GENERATOR = 3n;

const sha256 = (...parts) => createHash('sha256').update(Buffer.concat(parts)).digest();
const salted = (data, salt) => sha256(salt, data, salt);
const toBytes = (number) => Buffer.from(number.toString(16).padStart(512, '0'), 'hex');
const toNumber = (bytes) => BigInt(`0x${Buffer.from(bytes).toString('hex')}`);

function power(base, exponent) {
  let result = 1n;
  for(let square = base % PRIME; exponent; exponent >>= 1n, square = square * square % PRIME) {
    if(exponent & 1n) result = result * square % PRIME;
  }
  return result;
}

const multiplier = () => toNumber(sha256(toBytes(PRIME), toBytes(GENERATOR)));

/** What the server stores of a password: the salts and the verifier, never the password. */
export function twoStepPassword(password, {hint, email, prime = PRIME} = {}) {
  const salt1 = randomBytes(40);
  const salt2 = randomBytes(16);
  const first = salted(salted(Buffer.from(password), salt1), salt2);
  const x = toNumber(salted(pbkdf2Sync(first, salt1, 100000, 64, 'sha512'), salt2));
  return {salt1, salt2, verifier: power(GENERATOR, x), hint, email, prime};
}

export function passwordFromSettings({new_algo, new_password_hash, hint}, email) {
  const {salt1, salt2} = new_algo;
  return {salt1, salt2, verifier: toNumber(new_password_hash), hint, email, prime: toNumber(new_algo.p)};
}

const algorithm = ({salt1, salt2, prime}) => ({
  _: 'passwordKdfAlgoSHA256SHA256PBKDF2HMACSHA512iter100000SHA256ModPow',
  salt1: new Uint8Array(salt1),
  salt2: new Uint8Array(salt2),
  g: Number(GENERATOR),
  p: new Uint8Array(toBytes(prime))
});

/** `account.password` with a fresh `srp_id` and `srp_B`, which one check consumes. */
export function passwordChallenge(session, password) {
  const secureAlgo = {_: 'securePasswordKdfAlgoPBKDF2HMACSHA512iter100000', salt: new Uint8Array(randomBytes(8))};
  const newAlgo = algorithm(password ?? {salt1: randomBytes(40), salt2: randomBytes(16), prime: PRIME});
  if(!password) {
    return {
      _: 'account.password',
      pFlags: {},
      new_algo: newAlgo,
      new_secure_algo: secureAlgo,
      secure_random: new Uint8Array(randomBytes(256))
    };
  }
  const b = toNumber(randomBytes(256));
  const B = (multiplier() * password.verifier + power(GENERATOR, b)) % PRIME;
  session.srp = {id: String(toNumber(randomBytes(7))), b, B};
  return {
    _: 'account.password',
    pFlags: {has_password: true, ...(password.email && {has_recovery: true})},
    current_algo: algorithm(password),
    srp_B: new Uint8Array(toBytes(B)),
    srp_id: session.srp.id,
    ...(password.hint && {hint: password.hint}),
    new_algo: newAlgo,
    new_secure_algo: secureAlgo,
    secure_random: new Uint8Array(randomBytes(256))
  };
}

export function checkPassword(session, password, input, error) {
  const challenge = session.srp;
  session.srp = undefined;
  if(String(input.srp_id) !== challenge?.id) {
    throw error('SRP_ID_INVALID');
  }

  const A = toNumber(input.A);
  const u = toNumber(sha256(toBytes(A), toBytes(challenge.B)));
  const key = sha256(toBytes(power(A * power(password.verifier, u) % PRIME, challenge.b)));
  const group = sha256(toBytes(PRIME)).map((byte, i) => byte ^ sha256(toBytes(GENERATOR))[i]);
  const proof = sha256(group, sha256(password.salt1), sha256(password.salt2), toBytes(A), toBytes(challenge.B), key);
  if(!proof.equals(Buffer.from(input.M1))) {
    throw error('PASSWORD_HASH_INVALID');
  }
}
