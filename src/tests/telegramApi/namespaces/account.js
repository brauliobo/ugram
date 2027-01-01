import {randomBytes} from 'node:crypto';
import {sessionOfLoginToken, sendCode, sentCode, HOME_DC, RELYING_PARTY, unixTime} from '../world/login';
import {checkPassword, passwordChallenge, passwordFromSettings} from '../world/srp';
import {getPeerTypeNotifySettings, globalPrivacy} from '../world/chatlist';
import {extrasFor} from '../world/extras';
import {mediaOf} from '../world/media';
import {sniffImageDimensions} from '../world/mediaBytes';
import {settingsState} from '../world/settings';

function defaultAuthorization(world, overrides = {}) {
  return {
    _: 'authorization',
    pFlags: {},
    hash: 0,
    device_model: 'Browser',
    platform: 'web',
    system_version: 'Linux',
    api_id: 1,
    app_name: 'Telegram Web',
    app_version: '1.0',
    date_created: world.now,
    date_active: world.now,
    ip: '192.0.2.1',
    country: 'US',
    region: '',
    ...overrides
  };
}

function accountSessions(world, me) {
  const account = world.account(me);
  account.authorizations ??= [defaultAuthorization(world, {pFlags: {current: true}})];
  account.authorizationTtlDays ??= 180;
  return account;
}

function verifyPhone({phone_code_hash, phone_code}, phone, {server, error}) {
  const sent = sentCode(server, phone, phone_code_hash, error);
  if(sent.code !== phone_code) throw error('PHONE_CODE_INVALID');
  server.codes.delete(phone);
}

export default {
  'account.getPassword'(params, {world, me, session, error}) {
    const user = world.users.get(me ?? session.passwordFor);
    if(!user) {
      throw error('AUTH_KEY_UNREGISTERED');
    }
    const challenge = passwordChallenge(session, user.password);
    if(world.account(user.id).passport?.size) challenge.pFlags.has_secure_values = true;
    if(user.pendingPassword) challenge.email_unconfirmed_pattern = user.pendingPassword.email;
    if(user.loginEmail) challenge.login_email_pattern = user.loginEmail.pattern;
    return challenge;
  },

  'account.updatePasswordSettings'({password, new_settings: settings}, {world, me, session, error}) {
    const user = world.users.get(me);
    if(user.password) checkPassword(session, user.password, password, error);
    else if(password._ !== 'inputCheckPasswordEmpty') throw error('PASSWORD_HASH_INVALID');
    if(settings.new_secure_settings) user.secureSettings = settings.new_secure_settings;
    if(settings.new_password_hash) {
      const email = settings.email ?? user.password?.email;
      const next = settings.new_password_hash.length ? passwordFromSettings(settings, email) : undefined;
      if(email && email !== user.password?.email) {
        user.pendingPassword = next;
        throw error('EMAIL_UNCONFIRMED_6');
      }
      user.password = next;
    }
    return true;
  },

  'account.confirmPasswordEmail'({code}, {world, me, error}) {
    const user = world.users.get(me);
    if(!user.pendingPassword) throw error('EMAIL_HASH_EXPIRED');
    if(code !== '123456') throw error('CODE_INVALID');
    user.password = user.pendingPassword;
    delete user.pendingPassword;
    return true;
  },

  'account.deleteAccount'(params, {world, me, session, error}) {
    const user = world.users.get(me ?? session.passwordFor);
    if(!user) {
      throw error('AUTH_KEY_UNREGISTERED');
    }
    world.users.delete(user.id);
    session.userId = session.passwordFor = undefined;
    return true;
  },

  'auth.acceptLoginToken'({token}, {world, me, server, error}) {
    const session = sessionOfLoginToken(server, token);
    if(!session || session.scannedBy) throw error('AUTH_TOKEN_INVALID');
    if(session.loginToken.expires <= unixTime()) throw error('AUTH_TOKEN_EXPIRED');
    session.scannedBy = me;
    const account = accountSessions(world, me);
    const authorization = defaultAuthorization(world, {hash: account.authorizations.length, device_model: 'Desktop'});
    account.authorizations.push(authorization);
    return authorization;
  },

  'account.getAuthorizations'(params, {world, me}) {
    const account = accountSessions(world, me);
    return {
      _: 'account.authorizations',
      authorization_ttl_days: account.authorizationTtlDays,
      authorizations: account.authorizations.map((auth) => defaultAuthorization(world, auth))
    };
  },

  'account.changeAuthorizationSettings'({pFlags, hash, encrypted_requests_disabled, call_requests_disabled}, {world, me, error}) {
    const account = accountSessions(world, me);
    const auth = account.authorizations.find((entry) => String(entry.hash) === String(hash));
    if(!auth) {
      throw error('HASH_INVALID');
    }
    auth.pFlags = {...auth.pFlags};
    if(pFlags?.confirmed) delete auth.pFlags.unconfirmed;
    if(encrypted_requests_disabled !== undefined) {
      if(encrypted_requests_disabled) auth.pFlags.encrypted_requests_disabled = true;
      else delete auth.pFlags.encrypted_requests_disabled;
    }
    if(call_requests_disabled !== undefined) {
      if(call_requests_disabled) auth.pFlags.call_requests_disabled = true;
      else delete auth.pFlags.call_requests_disabled;
    }
    return true;
  },

  'account.setAuthorizationTTL'({authorization_ttl_days}, {world, me}) {
    const account = accountSessions(world, me);
    account.authorizationTtlDays = authorization_ttl_days;
    return true;
  },

  'account.resetAuthorization'({hash}, {world, me, error}) {
    const account = accountSessions(world, me);
    const idx = account.authorizations.findIndex((auth) => String(auth.hash) === String(hash));
    if(idx === -1) {
      throw error('HASH_INVALID');
    }
    account.authorizations.splice(idx, 1);
    return true;
  },

  'auth.resetAuthorizations'(params, {world, me}) {
    const account = accountSessions(world, me);
    account.authorizations = account.authorizations.filter((auth) => !!auth.pFlags?.current);
    return true;
  },

  'account.getWebAuthorizations'(params, {world, me}) {
    const authorizations = settingsState(world, me).webAuthorizations;
    const bots = new Set(authorizations.map((auth) => auth.bot_id));
    return {
      _: 'account.webAuthorizations',
      authorizations,
      users: Array.from(bots, (id) => world.userView(me, id))
    };
  },

  'account.resetWebAuthorization'({hash}, {world, me, error}) {
    const account = settingsState(world, me);
    const index = account.webAuthorizations.findIndex((auth) => String(auth.hash) === String(hash));
    if(index < 0) throw error('HASH_INVALID');
    account.webAuthorizations.splice(index, 1);
    return true;
  },

  'account.resetWebAuthorizations'(params, {world, me}) {
    settingsState(world, me).webAuthorizations = [];
    return true;
  },

  'account.getGlobalPrivacySettings'(params, {world, me}) {
    return globalPrivacy(world, me);
  },

  'account.getNotifySettings'({peer}, {world, me, error}) {
    if(peer?._ === 'inputNotifyPeer') {
      const target = world.peerFromInput(me, peer.peer, error);
      return world.dialogState(me, target).notifySettings ?? {_: 'peerNotifySettings', pFlags: {}};
    }
    if(peer?._ === 'inputNotifyCommunity') {
      const target = world.peerFromInput(me, peer.community, error);
      return world.dialogState(me, target).notifySettings ?? {_: 'peerNotifySettings', pFlags: {}};
    }
    const notifyType = {
      inputNotifyUsers: 'notifyUsers',
      inputNotifyChats: 'notifyChats',
      inputNotifyBroadcasts: 'notifyBroadcasts'
    }[peer?._];
    if(!notifyType) {
      throw error('PEER_ID_INVALID');
    }
    return getPeerTypeNotifySettings(world, me, notifyType);
  },

  'account.getThemes'(params, {world, me}) {
    return {_: 'account.themes', hash: 0, themes: settingsState(world, me).themes};
  },

  'account.getContentSettings'(params, {world, me}) {
    return settingsState(world, me).contentSettings;
  },

  'account.sendVerifyEmailCode'({purpose, email}, {session}) {
    session.emailChange = {purpose: purpose._, email};
    return {_: 'account.sentEmailCode', email_pattern: email, length: 6};
  },

  'account.verifyEmail'({purpose, verification}, {world, me, session, error}) {
    if(session.emailChange?.purpose !== purpose._) throw error('EMAIL_VERIFY_EXPIRED');
    if(verification.code !== '123456') throw error('CODE_INVALID');
    const {email} = session.emailChange;
    delete session.emailChange;
    if(purpose._ === 'emailVerifyPurposePassport') session.passportEmail = email;
    else world.users.get(me).loginEmail = {pattern: email, resetPeriod: 86400};
    return {_: 'account.emailVerified', email};
  },

  'account.initPasskeyRegistration'(params, {world, me, session}) {
    const user = world.users.get(me);
    const id = Buffer.from(`${user.dcId ?? HOME_DC}:${me}`).toString('base64url');
    session.registrationChallenge = randomBytes(32).toString('base64url');
    const publicKey = {
      rp: {id: RELYING_PARTY, name: 'Telegram'},
      user: {id, name: user.firstName, displayName: user.firstName},
      challenge: session.registrationChallenge,
      pubKeyCredParams: [{type: 'public-key', alg: -7}]
    };
    return {_: 'account.passkeyRegistrationOptions', options: {_: 'dataJSON', data: JSON.stringify({publicKey})}};
  },

  'account.registerPasskey'({credential}, {world, me, session}) {
    const {id, response} = credential;
    const client = JSON.parse(response.client_data.data);
    if(client.type !== 'webauthn.create' || client.challenge !== session.registrationChallenge ||
      new URL(client.origin).hostname !== RELYING_PARTY || !response.attestation_data.length) {
      throw new Error('Invalid WebAuthn registration response');
    }
    delete session.registrationChallenge;
    const passkey = {_: 'passkey', id, name: 'Platform passkey', date: world.now};
    const passkeys = settingsState(world, me).passkeys;
    passkeys.push(passkey);
    return passkey;
  },

  'account.deletePasskey'({id}, {world, me}) {
    const passkeys = settingsState(world, me).passkeys;
    const index = passkeys.findIndex((passkey) => passkey.id === id);
    if(index < 0) return false;
    passkeys.splice(index, 1);
    return true;
  },

  'account.sendChangePhoneCode'({phone_number}, {world, server, error}) {
    if(world.userByPhone(phone_number)) throw error('PHONE_NUMBER_OCCUPIED');
    if(phone_number.length < 5) throw error('PHONE_NUMBER_INVALID');
    return sendCode(server, phone_number, {_: 'auth.sentCodeTypeSms', length: 5});
  },

  'account.changePhone'(params, context) {
    const {world, me} = context;
    verifyPhone(params, params.phone_number, context);
    world.users.get(me).phone = params.phone_number;
    return world.userView(me, me);
  },

  'account.sendConfirmPhoneCode'({hash}, {world, me, server, error}) {
    const user = world.users.get(me);
    if(hash !== user.confirmationHash) throw error('HASH_INVALID');
    return sendCode(server, user.phone, {_: 'auth.sentCodeTypeCall', length: 5});
  },

  'account.confirmPhone'(params, context) {
    const user = context.world.users.get(context.me);
    verifyPhone(params, user.phone, context);
    delete user.confirmationHash;
    return true;
  },

  'account.invalidateSignInCodes'({codes}, {world, me, server}) {
    const {phone} = world.users.get(me);
    if(codes.includes(server.loginCode(phone))) server.codes.delete(phone);
    return true;
  },

  'account.updateDeviceLocked'({period}, {session}) {
    session.notificationLockDelay = period;
    return true;
  },

  'account.getAccountTTL'(_, {world, me}) {
    const account = world.account(me);
    account.inactivityDays ??= 730;
    return {_: 'accountDaysTTL', days: account.inactivityDays};
  },

  'account.setAccountTTL'({ttl}, {world, me}) {
    world.account(me).inactivityDays = ttl.days;
    return true;
  },

  'account.getSavedMusicIds'(params, {world, me}) {
    const user = world.users.get(me);
    const ids = (user.savedMusicList || []).map((doc) => String(doc.id));
    return {_: 'account.savedMusicIds', ids};
  },

  'account.saveMusic'({pFlags, id, after_id}, {world, me, error}) {
    const user = world.users.get(me);
    user.savedMusicList ??= [];
    const docId = String(id?.id ?? '');
    if(!docId) {
      throw error('DOCUMENT_INVALID');
    }
    if(pFlags?.unsave) {
      user.savedMusicList = user.savedMusicList.filter((doc) => String(doc.id) !== docId);
    } else {
      const existing = world.files.files.get(docId)?.document || world.files.media.documents.get(docId)?.meta;
      if(!existing) {
        throw error('DOCUMENT_INVALID');
      }
      const list = user.savedMusicList.filter((doc) => String(doc.id) !== docId);
      const previous = after_id ? list.findIndex((doc) => String(doc.id) === String(after_id.id)) : -1;
      if(after_id && previous === -1) throw error('DOCUMENT_INVALID');
      list.splice(previous + 1, 0, existing);
      user.savedMusicList = list;
    }
    return true;
  },

  'account.setMainProfileTab'({tab}, {world, me}) {
    world.users.get(me).mainTab = tab;
    return true;
  },

  'account.getTmpPassword'({password, period}, {world, me, session, error}) {
    const user = world.users.get(me);
    if(!user?.password) {
      throw error('PASSWORD_MISSING');
    }
    checkPassword(session, user.password, password, error);
    const bytes = new Uint8Array(randomBytes(32));
    const validUntil = unixTime() + period;
    session.tmpPasswords ??= [];
    session.tmpPasswords.push({bytes, validUntil});
    return {_: 'account.tmpPassword', tmp_password: bytes, valid_until: validUntil};
  },

  'account.updateStatus'() {
    return true;
  },

  'account.updateBirthday'({birthday}, {world, me, error}) {
    if(birthday && (birthday.month < 1 || birthday.month > 12 || birthday.day < 1 || birthday.day > 31)) {
      throw error('BIRTHDAY_INVALID');
    }
    world.users.get(me).birthday = birthday;
    return true;
  },

  'account.getCollectibleEmojiStatuses'({hash}, {world, me}) {
    const user = world.users.get(me);
    const statuses = (user?.savedGifts || [])
    .filter((s) => s.gift?._ === 'starGiftUnique')
    .map((s) => {
      const backdrop = s.gift.attributes?.find((a) => a._ === 'starGiftAttributeBackdrop');
      const model = s.gift.attributes?.find((a) => a._ === 'starGiftAttributeModel');
      const pattern = s.gift.attributes?.find((a) => a._ === 'starGiftAttributePattern');
      return {
        _: 'emojiStatusCollectible',
        pFlags: {},
        collectible_id: s.gift.id,
        document_id: model?.document?.id || '1',
        title: s.gift.title || 'Gift',
        slug: s.gift.slug,
        pattern_document_id: pattern?.document?.id || '1',
        center_color: backdrop?.center_color || 0x3b82f6,
        edge_color: backdrop?.edge_color || 0x1d4ed8,
        pattern_color: backdrop?.pattern_color || 0x1e3a8a,
        text_color: backdrop?.text_color || 0xffffff
      };
    });
    return {_: 'account.emojiStatuses', hash: 1, statuses};
  },

  'account.getReactionsNotifySettings'(params, {world, me}) {
    return settingsState(world, me).reactionsNotifySettings;
  },

  'account.getContactSignUpNotification'(params, {world, me}) {
    return settingsState(world, me).contactSignUpSilent;
  },

  'account.getSavedRingtones'(_params, {world, me}) {
    const list = extrasFor(world).ringtonesByUser.get(me) || [];
    return {
      _: 'account.savedRingtones',
      hash: list.length,
      ringtones: list.slice()
    };
  },

  'account.saveRingtone'({id, unsave}, {world, me}) {
    const state = extrasFor(world);
    const list = state.ringtonesByUser.get(me) || [];
    const docId = String(id?.id);
    if(unsave) {
      state.ringtonesByUser.set(me, list.filter((doc) => String(doc.id) !== docId));
    } else {
      const file = world.files.files.get(Number(docId))?.document;
      if(file && !list.some((doc) => String(doc.id) === docId)) {
        list.push(file);
        state.ringtonesByUser.set(me, list);
      }
    }
    world.publish(me, {_: 'updateSavedRingtones'});
    return {_: 'account.savedRingtone'};
  },

  'account.getWallPapers'(_params, {world, me}) {
    const list = extrasFor(world).wallPapersByUser.get(me) || [];
    return {
      _: 'account.wallPapers',
      hash: '0',
      wallpapers: list
    };
  },

  'account.uploadWallPaper'({file, mime_type, settings}, {world, me, error}) {
    const store = mediaOf(world);
    const bytes = store.assembleUpload(me, file, error);
    const dims = sniffImageDimensions(bytes) ?? {w: 160, h: 120};
    const doc = store.registerDocument({
      mimeType: mime_type || 'image/jpeg',
      bytes,
      width: dims.w,
      height: dims.h,
      thumb: true,
      stripped: true,
      attributes: [
        {_: 'documentAttributeImageSize', w: dims.w, h: dims.h},
        {_: 'documentAttributeFilename', file_name: file?.name || 'wallpaper.jpg'}
      ]
    });
    const id = String(world.nextUid++);
    const wallPaper = {
      _: 'wallPaper',
      pFlags: {creator: true},
      id,
      access_hash: String(Number(id) * 7919),
      slug: `wp-${id}`,
      document: doc,
      settings: settings || {_: 'wallPaperSettings', pFlags: {}}
    };
    const state = extrasFor(world);
    const list = state.wallPapersByUser.get(me) || [];
    list.unshift(wallPaper);
    state.wallPapersByUser.set(me, list);
    return wallPaper;
  },

  'account.installWallPaper'() {
    return true;
  }
};
