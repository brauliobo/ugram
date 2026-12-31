const digits = (phone) => phone.replace(/\D/g, '');

function authorization(world, userId) {
  return {_: 'auth.authorization', pFlags: {}, user: world.userView(userId, userId)};
}

export default {
  'auth.initPasskeyLogin'(params, {world}) {
    const publicKey = {challenge: btoa(`challenge-${++world.now}`).replace(/=+$/, ''), rpId: 'example.com'};
    return {_: 'auth.passkeyLoginOptions', options: {_: 'dataJSON', data: JSON.stringify({publicKey})}};
  },

  'auth.sendCode'({phone_number}, {server, world, error}) {
    const phone = digits(phone_number);
    if(phone.length < 5) {
      throw error('PHONE_NUMBER_INVALID');
    }

    const code = {code: '12345', hash: `hash-${phone}-${++world.now}`};
    server.codes.set(phone, code);
    return {_: 'auth.sentCode', pFlags: {}, type: {_: 'auth.sentCodeTypeApp', length: code.code.length}, phone_code_hash: code.hash};
  },

  'auth.signIn'({phone_number, phone_code_hash, phone_code}, {server, world, session, error}) {
    const phone = digits(phone_number);
    const sent = server.codes.get(phone);
    if(sent?.hash !== phone_code_hash) {
      throw error('PHONE_CODE_EXPIRED');
    }
    if(!phone_code) {
      throw error('PHONE_CODE_EMPTY');
    }
    if(phone_code !== sent.code) {
      throw error('PHONE_CODE_INVALID');
    }

    const user = [...world.users.values()].find((user) => user.phone === phone);
    if(!user) {
      throw error('PHONE_NUMBER_UNOCCUPIED');
    }

    server.codes.delete(phone);
    session.userId = user.id;
    return authorization(world, user.id);
  },

  'auth.exportLoginToken'(params, {world}) {
    return {_: 'auth.loginToken', expires: world.now + 7200, token: new Uint8Array([1, 2, 3, 4])};
  },

  'auth.logOut'(params, {session}) {
    session.userId = undefined;
    return {_: 'auth.loggedOut', pFlags: {}};
  }
};
