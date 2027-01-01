import {extrasFor} from '../world/others';

function notifyKey(peer) {
  if(!peer) return '';
  if(peer._ === 'inputNotifyPeer') return `peer:${peer.peer?.user_id ?? peer.peer?.chat_id ?? peer.peer?.channel_id ?? ''}`;
  return peer._;
}

export default {
  'account.getNotifySettings'({peer}, {world, me}) {
    const map = extrasFor(world).notifySettingsByUser.get(me);
    return map?.get(notifyKey(peer)) || {_: 'peerNotifySettings'};
  },

  'account.updateNotifySettings'({peer, settings}, {world, me}) {
    const state = extrasFor(world);
    let map = state.notifySettingsByUser.get(me);
    if(!map) {
      map = new Map();
      state.notifySettingsByUser.set(me, map);
    }
    map.set(notifyKey(peer), {
      _: 'peerNotifySettings',
      show_previews: settings.show_previews,
      silent: settings.silent,
      mute_until: settings.mute_until,
      sound: settings.sound,
      stories_muted: settings.stories_muted,
      stories_hide_sender: settings.stories_hide_sender,
      stories_sound: settings.stories_sound
    });
    return true;
  },

  'account.getReactionsNotifySettings'() {
    return {
      _: 'reactionsNotifySettings',
      sound: {_: 'notificationSoundDefault'},
      show_previews: true
    };
  },

  'account.getContactSignUpNotification'() {
    return false;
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
    return {_: 'account.savedRingtone'};
  },

  'account.getConnectedBots'() {
    return {_: 'account.connectedBots', connected_bots: [], users: []};
  },

  'account.getWebAuthorizations'() {
    return {_: 'account.webAuthorizations', authorizations: [], users: []};
  },

  'payments.getStarsStatus'({ton}) {
    return {
      _: 'payments.starsStatus',
      balance: ton ? {_: 'starsTonAmount', amount: 0} : {_: 'starsAmount', amount: 0, nanos: 0},
      chats: [],
      users: []
    };
  }
};
