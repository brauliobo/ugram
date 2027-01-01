import {randomBytes} from 'node:crypto';
import {checkPassword, passwordChallenge} from '../world/srp';
import {getPeerTypeNotifySettings, globalPrivacy} from '../world/chatlist';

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

  'account.getBusinessChatLinks'() {
    return {_: 'account.businessChatLinks', links: [], chats: [], users: []};
  },

  'account.getWebAuthorizations'() {
    return {_: 'account.webAuthorizations', authorizations: [], users: []};
  },

  'account.getConnectedBots'() {
    return {_: 'account.connectedBots', connected_bots: [], users: []};
  },

  'account.getGlobalPrivacySettings'(params, {world, me}) {
    return globalPrivacy(world, me);
  },

  'account.getNotifySettings'({peer}, {world, me, error}) {
    if(peer?._ === 'inputNotifyPeer') {
      const target = world.peerFromInput(me, peer.peer, error);
      return world.dialogState(me, target).notifySettings ?? {_: 'peerNotifySettings'};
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

  'account.getThemes'() {
    return {_: 'account.themes', hash: 0, themes: []};
  },

  'account.getContentSettings'() {
    return {_: 'account.contentSettings', pFlags: {}};
  },

  'account.getPrivacy'() {
    return {_: 'account.privacyRules', rules: [{_: 'privacyValueAllowAll'}], chats: [], users: []};
  },

  'account.getAccountTTL'() {
    return {_: 'accountDaysTTL', days: 180};
  },

  'account.getPasskeys'() {
    return {_: 'account.passkeys', passkeys: []};
  },

  'account.getTmpPassword'({password, period}, {world, me, session, error}) {
    const user = world.users.get(me);
    if(!user?.password) {
      throw error('PASSWORD_MISSING');
    }
    checkPassword(session, user.password, password, error);
    const bytes = new Uint8Array(randomBytes(32));
    const validUntil = world.now + (period || 60);
    session.tmpPasswords ??= [];
    session.tmpPasswords.push({bytes, validUntil});
    return {_: 'account.tmpPassword', tmp_password: bytes, valid_until: validUntil};
  },

  'account.updateStatus'() {
    return true;
  },

  'account.updateEmojiStatus'({emoji_status}, {world, me}) {
    const user = world.users.get(me);
    if(user) user.emojiStatus = emoji_status;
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
  }
};
