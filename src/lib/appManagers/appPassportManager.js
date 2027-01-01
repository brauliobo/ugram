import {AppManager} from '@appManagers/manager';
import bytesCmp from '@helpers/bytes/bytesCmp';
import {randomLong} from '@helpers/random';

const typeOf = (kind) => ({_: 'secureValueType' + kind});
const kindOf = (type) => type._.slice('secureValueType'.length);
const fieldKey = (name) => name.replace(/[A-Z]/g, (letter) => '_' + letter.toLowerCase()).replace(/^_/, '');
const fieldName = (key) => key.replace(/_(.)/g, (_, letter) => letter.toUpperCase());
const emailPurpose = {_: 'emailVerifyPurposePassport'};
const slots = ['frontSide', 'reverseSide', 'selfie', 'files', 'translation'];
const multiple = (slot) => slot === 'files' || slot === 'translation';

function requirements(item) {
  if(item._ === 'secureRequiredTypeOneOf') return item.types.flatMap(requirements);
  return [{
    kind:        kindOf(item.type),
    nativeNames: !!item.pFlags.native_names,
    selfie:      !!item.pFlags.selfie_required,
    translation: !!item.pFlags.translation_required
  }];
}

function issuesFor(value, errors) {
  const issues = {};
  for(const error of errors) {
    if(error.type._ !== value.type._) continue;
    if(error.hash && bytesCmp(error.hash, value.hash)) issues.general = error.text;
    if(error.data_hash && value.data && bytesCmp(error.data_hash, value.data.data_hash)) {
      issues[fieldName(error.field)] = error.text;
    }
    if(error.file_hash) {
      const slot = {
        secureValueErrorFrontSide:        'frontSide',
        secureValueErrorReverseSide:      'reverseSide',
        secureValueErrorSelfie:           'selfie',
        secureValueErrorFile:             'files',
        secureValueErrorFiles:            'files',
        secureValueErrorTranslationFile:  'translation',
        secureValueErrorTranslationFiles: 'translation'
      }[error._];
      const hashes = [error.file_hash].flat();
      const files = [value[fieldKey(slot)]].flat().filter(Boolean);
      if(hashes.every((hash) => files.some((file) => bytesCmp(file.file_hash, hash)))) issues[slot] = error.text;
    }
  }
  return issues;
}

export default class AppPassportManager extends AppManager {
  async getPassportConfig() {
    const result = await this.apiManager.invokeApiSingle('help.getPassportConfig', {hash: this.config?.hash || 0});
    if(result._ === 'help.passportConfig') this.config = result;
    return JSON.parse(this.config.countries_langs.data);
  }

  async getAuthorizationForm({botId, scope, publicKey, nonce, payload}) {
    const challenge = scope.startsWith('{') && scope.endsWith('}') ? {nonce} : {payload};
    if(!Object.values(challenge)[0]) throw new Error('PASSPORT_CHALLENGE_INVALID');
    const form = await this.apiManager.invokeApi('account.getAuthorizationForm', {
      bot_id: botId, scope, public_key: publicKey
    });
    this.appUsersManager.saveApiUsers(form.users);
    const bot = form.users.find((user) => String(user.id) === botId && user.pFlags.bot);
    if(!bot) throw new Error('PASSPORT_SERVICE_INVALID');
    return {
      service:  [bot.first_name, bot.last_name].filter(Boolean).join(' '),
      policy:   form.privacy_policy_url,
      groups:   form.required_types.map(requirements),
      request:  {botId, scope, publicKey, challenge},
      records:  form.values,
      problems: form.errors
    };
  }

  async unlock({password, state, form}) {
    const proof = await this.passwordManager.getInputCheckPassword({password, state});
    const settings = await this.passwordManager.getPasswordSettings(proof);
    if(!settings.secure_settings && state.pFlags.has_secure_values) throw new Error('PASSPORT_SECRET_INVALID');
    const {session, created} = await this.cryptoWorker.invokeCrypto(
      'passport-unlock', password, settings.secure_settings, state.new_secure_algo
    );
    if(created) {
      const fresh = await this.passwordManager.getState();
      await this.apiManager.invokeApi('account.updatePasswordSettings', {
        password: await this.passwordManager.getInputCheckPassword({password, state: fresh}),
        new_settings: {_: 'account.passwordInputSettings', new_secure_settings: created}
      });
    }
    const records = form ? form.records : await this.getAllSecureValues();
    const values = await Promise.all(records.map((value) => this.readValue(session, value, form?.problems)));
    return {session, values};
  }

  getAllSecureValues() {
    return this.apiManager.invokeApiSingle('account.getAllSecureValues');
  }

  async getSecureValue({session, kind, problems}) {
    const [value] = await this.apiManager.invokeApi('account.getSecureValue', {types: [typeOf(kind)]});
    return value && this.readValue(session, value, problems);
  }

  async readValue(session, value, problems = []) {
    const fields = {};
    if(value.data) {
      const data = await this.cryptoWorker.invokeCrypto('passport-decrypt', session, value.data);
      for(const [key, text] of Object.entries(data)) fields[fieldName(key)] = text;
    }
    const kind = kindOf(value.type);
    if(value.plain_data) fields.contact = value.plain_data[fieldKey(kind)];
    const scans = {};
    for(const slot of slots) {
      const item = value[fieldKey(slot)];
      if(item) scans[slot] = [item].flat().map((record) => ({record}));
    }
    return {kind, fields, scans, issues: issuesFor(value, problems), record: value};
  }

  async getScan(session, record) {
    const {id, access_hash, dc_id: dcId, size} = record;
    const location = {_: 'inputSecureFileLocation', id, access_hash};
    const bytes = new Uint8Array(Number(size));
    const limit = 512 * 1024;
    for(let offset = 0; offset < bytes.length; offset += limit) {
      const part = await this.apiFileManager.requestFilePart({dcId, location, offset, limit});
      bytes.set(part.bytes, offset);
    }
    return this.cryptoWorker.invokeCrypto('passport-decrypt', session, record, bytes);
  }

  async inputScan(session, {record, file}) {
    if(record) return {_: 'inputSecureFile', id: record.id, access_hash: record.access_hash};
    const {blob, ...encrypted} = await this.cryptoWorker.invokeCrypto('passport-encrypt', session, file, true);
    const {id, parts} = await this.apiFileManager.upload({file: blob, fileName: randomLong()});
    return {_: 'inputSecureFileUploaded', id, parts, ...encrypted};
  }

  async saveSecureValue({session, kind, fields, scans, verification}) {
    const value = {_: 'inputSecureValue', type: typeOf(kind)};
    if(fields.contact) {
      const {contact} = fields;
      if(verification) {
        if(kind === 'Phone') {
          await this.appAccountManager.verifyPhone(contact, verification.token, verification.code);
        } else {
          await this.appAccountManager.verifyEmail(emailPurpose, {_: 'emailVerificationCode', code: verification.code});
        }
      }
      value.plain_data = {_: 'securePlain' + kind, [fieldKey(kind)]: contact};
    } else if(Object.keys(fields).length) {
      const data = Object.fromEntries(Object.entries(fields).map(([name, text]) => [fieldKey(name), text]));
      value.data = await this.cryptoWorker.invokeCrypto('passport-encrypt', session, data);
    }
    for(const [slot, items] of Object.entries(scans)) {
      if(!items.length) continue;
      const files = [];
      for(const item of items) files.push(await this.inputScan(session, item));
      value[fieldKey(slot)] = multiple(slot) ? files : files[0];
    }
    try {
      const saved = await this.apiManager.invokeApi('account.saveSecureValue', {value, secure_secret_id: session.id});
      return {saved: await this.readValue(session, saved)};
    } catch(error) {
      if(error.type === 'PHONE_VERIFICATION_NEEDED') {
        const sent = await this.appAccountManager.sendVerifyPhoneCode(fields.contact);
        return {verification: {token: sent.phone_code_hash, length: sent.type.length}};
      }
      if(error.type === 'EMAIL_VERIFICATION_NEEDED') {
        const sent = await this.appAccountManager.sendVerifyEmailCode(emailPurpose, fields.contact);
        return {verification: {length: sent.length}};
      }
      throw error;
    }
  }

  deleteSecureValue(kinds) {
    return this.apiManager.invokeApi('account.deleteSecureValue', {types: kinds.map(typeOf)});
  }

  async acceptAuthorization({session, request, choices}) {
    const selected = choices.map(({record, requiredScans}) => ({
      name:  fieldKey(kindOf(record.type)),
      value: record,
      slots: requiredScans.map(fieldKey)
    }));
    const credentials = await this.cryptoWorker.invokeCrypto('passport-credentials', session, request, selected);
    return this.apiManager.invokeApi('account.acceptAuthorization', {
      bot_id:       request.botId,
      scope:        request.scope,
      public_key:   request.publicKey,
      value_hashes: selected.map(({value}) => ({_: 'secureValueHash', type: value.type, hash: value.hash})),
      credentials
    });
  }

  setSecureValueErrors(userId, errors) {
    return this.apiManager.invokeApiSingle('users.setSecureValueErrors', {
      id: this.appUsersManager.getUserInput(userId),
      errors
    });
  }
}
