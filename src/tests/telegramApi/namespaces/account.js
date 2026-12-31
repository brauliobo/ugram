import {passwordChallenge} from '../world/srp';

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

  'account.getGlobalPrivacySettings'() {
    return {_: 'globalPrivacySettings', pFlags: {}};
  },

  'account.getNotifySettings'() {
    return {_: 'peerNotifySettings'};
  },

  'account.getThemes'() {
    return {_: 'account.themes', hash: 0, themes: []};
  },

  'account.getContentSettings'() {
    return {_: 'account.contentSettings', pFlags: {}};
  },

  'account.updateStatus'() {
    return true;
  }
};
