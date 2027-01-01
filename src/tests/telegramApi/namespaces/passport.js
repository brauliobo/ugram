import {createHash, randomBytes} from 'node:crypto';
import {checkPassword} from '../world/srp';
import {mediaOf} from '../world/media';

function service(world, params, error) {
  const bot = world.users.get(Number(params.bot_id));
  if(!bot?.bot) throw error('BOT_INVALID');
  if(bot.passport.key !== params.public_key || bot.passport.scope !== params.scope) throw new Error('Invalid Passport request');
  return bot;
}

function saveFile(input, {world, me, error}) {
  const files = world.account(me).passportFiles ??= new Map();
  if(input._ === 'inputSecureFile') {
    const {record} = files.get(String(input.id));
    if(record.access_hash !== input.access_hash) throw new Error('Invalid document reference');
    return record;
  }
  const bytes = mediaOf(world).assembleUpload(me, {...input, _: 'inputFile'}, error);
  if(createHash('md5').update(bytes).digest('hex') !== input.md5_checksum) throw new Error('Invalid scan checksum');
  const record = {
    _: 'secureFile', id: input.id, access_hash: files.size + 1, size: bytes.length, dc_id: 2, date: world.now,
    file_hash: input.file_hash, secret: input.secret
  };
  files.set(String(input.id), {record, bytes});
  return record;
}

export default {
  'account.getPasswordSettings'({password}, {session, world, me, error}) {
    const user = world.users.get(me);
    checkPassword(session, user.password, password, error);
    return {_: 'account.passwordSettings', email: user.password.email, secure_settings: user.secureSettings};
  },

  'account.getAuthorizationForm'(params, {world, me, error}) {
    const bot = service(world, params, error);
    const {required, errors} = bot.passport;
    return {
      _: 'account.authorizationForm',
      required_types: required,
      values: [...(world.account(me).passport?.values() || [])],
      errors,
      users: [world.userView(me, bot.id)]
    };
  },

  'help.getPassportConfig'({hash}) {
    if(hash === 1) return {_: 'help.passportConfigNotModified'};
    return {_: 'help.passportConfig', hash: 1, countries_langs: {_: 'dataJSON', data: JSON.stringify({US: 'en', BR: 'pt'})}};
  },

  'account.getAllSecureValues'(params, {world, me}) {
    return [...(world.account(me).passport?.values() || [])];
  },

  'account.getSecureValue'({types}, {world, me}) {
    return types.map((type) => world.account(me).passport?.get(type._)).filter(Boolean);
  },

  'account.saveSecureValue'({value, secure_secret_id}, context) {
    const {world, me, error, session} = context;
    if(world.users.get(me).secureSettings?.secure_secret_id !== secure_secret_id) throw error('SECURE_SECRET_REQUIRED');
    const plain = value.plain_data;
    if(plain?.phone && session.passportPhone !== plain.phone) throw error('PHONE_VERIFICATION_NEEDED');
    if(plain?.email && session.passportEmail !== plain.email) throw error('EMAIL_VERIFICATION_NEEDED');
    const values = world.account(me).passport ??= new Map();
    const saved = {...value, _: 'secureValue', hash: new Uint8Array(randomBytes(32))};
    for(const key of ['front_side', 'reverse_side', 'selfie']) {
      if(value[key]) saved[key] = saveFile(value[key], context);
    }
    for(const key of ['files', 'translation']) {
      if(value[key]) saved[key] = value[key].map((input) => saveFile(input, context));
    }
    values.set(value.type._, saved);
    return saved;
  },

  'account.sendVerifyPhoneCode'({phone_number}, {session}) {
    const hash = randomBytes(12).toString('hex');
    session.pendingPhone = {number: phone_number, hash};
    return {_: 'auth.sentCode', type: {_: 'auth.sentCodeTypeSms', length: 5}, phone_code_hash: hash};
  },

  'account.verifyPhone'({phone_number, phone_code_hash, phone_code}, {session, error}) {
    if(session.pendingPhone?.hash !== phone_code_hash) throw error('PHONE_CODE_EXPIRED');
    if(session.pendingPhone.number !== phone_number) throw error('PHONE_NUMBER_INVALID');
    if(phone_code !== '12345') throw error('PHONE_CODE_INVALID');
    session.passportPhone = phone_number;
    delete session.pendingPhone;
    return true;
  },

  'account.deleteSecureValue'({types}, {world, me}) {
    for(const type of types) world.account(me).passport.delete(type._);
    return true;
  },

  'account.acceptAuthorization'(params, {world, me, error}) {
    const bot = service(world, params, error);
    for(const {type, hash} of params.value_hashes) {
      const saved = world.account(me).passport.get(type._);
      if(!Buffer.from(saved.hash).equals(hash)) throw new Error('Invalid document hash');
    }
    bot.passport.authorization = params;
    return true;
  }
};
