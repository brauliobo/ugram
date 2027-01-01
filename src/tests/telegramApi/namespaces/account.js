import {randomBytes} from 'node:crypto';
import {unixTime} from '../world/login';
import {checkPassword, passwordChallenge} from '../world/srp';
import {getPeerTypeNotifySettings, globalPrivacy} from '../world/chatlist';
import {extrasFor} from '../world/extras';
import {mediaOf} from '../world/media';
import {sniffImageDimensions} from '../world/mediaBytes';
import {settingsState} from '../world/settings';

function defaultAuthorization(world, overrides = {}) {
  return {
    _: 'authorization',
    pFlags: {current: true, ...(overrides.pFlags || {})},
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
  account.authorizations ??= [defaultAuthorization(world)];
  account.authorizationTtlDays ??= 180;
  return account;
}

export default {
  'account.getPassword'(params, {world, me, session, error}) {
    const user = world.users.get(me ?? session.passwordFor);
    if(!user) {
      throw error('AUTH_KEY_UNREGISTERED');
    }
    return passwordChallenge(session, user.password);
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

  'account.getAuthorizations'(params, {world, me}) {
    const account = accountSessions(world, me);
    return {
      _: 'account.authorizations',
      authorization_ttl_days: account.authorizationTtlDays,
      authorizations: account.authorizations.map((auth) => defaultAuthorization(world, auth))
    };
  },

  'account.changeAuthorizationSettings'({hash, encrypted_requests_disabled, call_requests_disabled}, {world, me, error}) {
    const account = accountSessions(world, me);
    const auth = account.authorizations.find((entry) => String(entry.hash) === String(hash));
    if(!auth) {
      throw error('HASH_INVALID');
    }
    auth.pFlags = {...(auth.pFlags || {})};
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

  'account.changeAuthorizationSettings'({pFlags, hash}, {world, me, error}) {
    const item = accountSessions(world, me).authorizations.find((auth) => String(auth.hash) === String(hash));
    if(!item) throw error('HASH_INVALID');
    if(pFlags.confirmed) delete item.pFlags.unconfirmed;
    return true;
  },

  'account.getWebAuthorizations'(params, {world, me}) {
    return {_: 'account.webAuthorizations', authorizations: settingsState(world, me).webAuthorizations, users: []};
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

  'account.getAccountTTL'() {
    return {_: 'accountDaysTTL', days: 180};
  },

  'account.getSavedMusicIds'(params, {world, me}) {
    const user = world.users.get(me);
    const ids = (user.savedMusicList || []).map((doc) => String(doc.id));
    return {_: 'account.savedMusicIds', ids};
  },

  'account.saveMusic'({pFlags, id}, {world, me, error}) {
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
      if(!user.savedMusicList.some((doc) => String(doc.id) === docId)) {
        user.savedMusicList.unshift(existing);
      }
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
