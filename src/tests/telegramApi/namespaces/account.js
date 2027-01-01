import {randomBytes} from 'node:crypto';
import {checkPassword, passwordChallenge} from '../world/srp';
import {getPeerTypeNotifySettings, globalPrivacy} from '../world/chatlist';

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

  'account.getAuthorizations'(params, {world}) {
    return {
      _: 'account.authorizations',
      authorization_ttl_days: 180,
      authorizations: [{
        _: 'authorization',
        pFlags: {current: true},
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
        region: ''
      }]
    };
  },

  'account.getWebAuthorizations'() {
    return {_: 'account.webAuthorizations', authorizations: [], users: []};
  },

  'account.getConnectedBots'() {
    return {_: 'account.connectedBots', connected_bots: [], users: []};
  },

  'account.getBusinessChatLinks'() {
    return {_: 'account.businessChatLinks', links: [], chats: [], users: []};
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
  }
};
