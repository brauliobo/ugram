import {extrasFor} from '../world/extras';
import {mediaOf} from '../world/media';
import {settingsState} from '../world/settings';

function privacyPeers(world, me, rules) {
  const userIds = new Set();
  const chatIds = new Set();
  for(const rule of rules) {
    rule.users?.forEach((id) => userIds.add(id));
    rule.chats?.forEach((id) => chatIds.add(id));
  }
  return {
    users: [...userIds].map((id) => world.userView(me, id)),
    chats: [...chatIds].map((id) => world.chatView(me, id))
  };
}

function toOutputPrivacyRules(world, me, rules, error) {
  return (rules || []).map((rule) => {
    switch(rule?._) {
      case 'inputPrivacyValueAllowAll': return {_: 'privacyValueAllowAll'};
      case 'inputPrivacyValueDisallowAll': return {_: 'privacyValueDisallowAll'};
      case 'inputPrivacyValueAllowContacts': return {_: 'privacyValueAllowContacts'};
      case 'inputPrivacyValueAllowBots': return {_: 'privacyValueAllowBots'};
      case 'inputPrivacyValueDisallowBots': return {_: 'privacyValueDisallowBots'};
      case 'inputPrivacyValueAllowUsers':
        return {_: 'privacyValueAllowUsers', users: rule.users.map((u) => world.peerFromInput(me, u, error).user_id)};
      case 'inputPrivacyValueDisallowUsers':
        return {_: 'privacyValueDisallowUsers', users: rule.users.map((u) => world.peerFromInput(me, u, error).user_id)};
      case 'inputPrivacyValueAllowChatParticipants':
        return {_: 'privacyValueAllowChatParticipants', chats: rule.chats};
      case 'inputPrivacyValueDisallowChatParticipants':
        return {_: 'privacyValueDisallowChatParticipants', chats: rule.chats};
      default:
        return rule;
    }
  });
}

const INPUT_TO_PRIVACY_KEY = {
  inputPrivacyKeyStatusTimestamp: 'privacyKeyStatusTimestamp',
  inputPrivacyKeyChatInvite: 'privacyKeyChatInvite',
  inputPrivacyKeyPhoneCall: 'privacyKeyPhoneCall',
  inputPrivacyKeyPhoneP2P: 'privacyKeyPhoneP2P',
  inputPrivacyKeyForwards: 'privacyKeyForwards',
  inputPrivacyKeyProfilePhoto: 'privacyKeyProfilePhoto',
  inputPrivacyKeyPhoneNumber: 'privacyKeyPhoneNumber',
  inputPrivacyKeyAddedByPhone: 'privacyKeyAddedByPhone',
  inputPrivacyKeyVoiceMessages: 'privacyKeyVoiceMessages',
  inputPrivacyKeyAbout: 'privacyKeyAbout',
  inputPrivacyKeyBirthday: 'privacyKeyBirthday',
  inputPrivacyKeyStarGiftsAutoSave: 'privacyKeyStarGiftsAutoSave',
  inputPrivacyKeyNoPaidMessages: 'privacyKeyNoPaidMessages',
  inputPrivacyKeySavedMusic: 'privacyKeySavedMusic'
};

export default {
  'users.suggestBirthday'({id, birthday}, {world, me, server, error}) {
    const targetPeer = world.peerFromInput(me, id, error);
    const sent = world.send(me, targetPeer, {
      action: {_: 'messageActionSuggestBirthday', birthday}
    });
    return server.updates(me, [{_: 'updateNewMessage', message: sent.message, pts: sent.pts, pts_count: 1}]);
  },

  'account.getNotifyExceptions'(params, {world, me, server}) {
    const updates = [];
    for(const {peer, notifySettings} of world.account(me).dialogs.values()) {
      if(notifySettings) {
        updates.push({_: 'updateNotifySettings', peer: {_: 'notifyPeer', peer}, notify_settings: notifySettings});
      }
    }
    return server.updates(me, updates);
  },

  'account.resetNotifySettings'(params, {world, me}) {
    const state = settingsState(world, me);
    const account = world.account(me);
    account.peerTypeNotify = {};
    for(const dialog of account.dialogs.values()) {
      delete dialog.notifySettings;
    }
    state.contactSignUpSilent = false;
    state.reactionsNotifySettings = {
      _: 'reactionsNotifySettings',
      pFlags: {},
      messages_notify_from: {_: 'reactionNotificationsFromContacts'},
      stories_notify_from: {_: 'reactionNotificationsFromContacts'},
      sound: {_: 'notificationSoundDefault'},
      show_previews: true
    };
    return true;
  },

  'account.setReactionsNotifySettings'({settings}, {world, me}) {
    const state = settingsState(world, me);
    state.reactionsNotifySettings = settings;
    return state.reactionsNotifySettings;
  },

  'account.setContactSignUpNotification'({silent}, {world, me}) {
    settingsState(world, me).contactSignUpSilent = !!silent;
    return true;
  },

  'account.uploadRingtone'({file, file_name, mime_type}, {world, me, error}) {
    if(!String(mime_type || '').startsWith('audio/')) {
      throw error('RINGTONE_MIME_INVALID');
    }
    const bytes = mediaOf(world).assembleUpload(me, file, error);
    const doc = world.files.document({
      mimeType: mime_type || 'audio/ogg',
      bytes,
      attributes: [
        {_: 'documentAttributeFilename', file_name: file_name || 'ringtone.mp3'},
        {_: 'documentAttributeAudio', pFlags: {}, duration: 2}
      ]
    });
    const {ringtonesByUser} = extrasFor(world);
    const list = ringtonesByUser.get(me) ?? [];
    list.unshift(doc);
    ringtonesByUser.set(me, list);
    world.publish(me, {_: 'updateSavedRingtones'});
    return doc;
  },

  'account.getChatThemes'(params, {world, me}) {
    return {_: 'account.themes', hash: 0, themes: settingsState(world, me).themes};
  },

  'account.getWallPaper'({wallpaper}, {world, me, error}) {
    const found = extrasFor(world).wallPapersByUser.get(me)?.find((item) => {
      if(wallpaper?._ === 'inputWallPaperSlug') return item.slug === wallpaper.slug;
      return String(item.id) === String(wallpaper?.id);
    });
    if(!found) {
      throw error('WALLPAPER_INVALID');
    }
    return found;
  },

  'account.getMultiWallPapers'({wallpapers}, {world, me}) {
    const list = extrasFor(world).wallPapersByUser.get(me);
    return wallpapers.map((input) => list.find((item) => String(item.id) === String(input.id)));
  },

  'account.saveWallPaper'({wallpaper, settings, unsave}, {world, me}) {
    const store = extrasFor(world).wallPapersByUser;
    const list = store.get(me) || [];
    const index = list.findIndex((paper) => String(paper.id) === String(wallpaper.id));
    const [paper] = index < 0 ? [] : list.splice(index, 1);
    if(!unsave) list.unshift({...paper || {_: 'wallPaperNoFile', id: wallpaper.id, pFlags: {}}, settings});
    store.set(me, list);
    return true;
  },

  'account.resetWallPapers'(_, {world, me}) {
    const store = extrasFor(world).wallPapersByUser;
    store.set(me, (store.get(me) || []).filter((paper) => paper.pFlags.default));
    delete settingsState(world, me).installedWallpaper;
    return true;
  },

  'account.installTheme'({theme, pFlags}, {world, me}) {
    settingsState(world, me)[pFlags?.dark ? 'nightTheme' : 'dayTheme'] = theme;
    return true;
  },

  'account.updateColor'({pFlags, color}, {world, me}) {
    const user = world.users.get(me);
    if(pFlags?.for_profile) {
      user.profile_color = color || undefined;
    } else {
      user.color = color || undefined;
    }
    world.publish(me, {_: 'updateUser', user_id: me});
    return true;
  },

  'account.getPrivacy'({key}, {world, me, error}) {
    const privacyKey = INPUT_TO_PRIVACY_KEY[key?._];
    if(!privacyKey) {
      throw error('PRIVACY_KEY_INVALID');
    }
    const rules = settingsState(world, me).privacy.get(privacyKey) ?? [{_: 'privacyValueAllowAll'}];
    return {
      _: 'account.privacyRules',
      rules,
      ...privacyPeers(world, me, rules)
    };
  },

  'account.setPrivacy'({key, rules}, {world, me, error}) {
    const privacyKey = INPUT_TO_PRIVACY_KEY[key?._];
    if(!privacyKey) {
      throw error('PRIVACY_KEY_INVALID');
    }
    if(privacyKey === 'privacyKeyVoiceMessages' && !world.users.get(me).premium && rules.some((r) => r._ !== 'inputPrivacyValueAllowAll')) {
      throw error('PREMIUM_ACCOUNT_REQUIRED');
    }
    const converted = toOutputPrivacyRules(world, me, rules, error);
    settingsState(world, me).privacy.set(privacyKey, converted);
    world.publish(me, {_: 'updatePrivacy', key: {_: privacyKey}, rules: converted});
    return {
      _: 'account.privacyRules',
      rules: converted,
      ...privacyPeers(world, me, converted)
    };
  },

  'account.setContentSettings'({pFlags}, {world, me}) {
    const state = settingsState(world, me);
    const current = state.contentSettings.pFlags || {};
    state.contentSettings = {
      _: 'account.contentSettings',
      pFlags: {
        ...current,
        ...(pFlags?.sensitive_enabled ? {sensitive_enabled: true} : {})
      }
    };
    if(!pFlags?.sensitive_enabled) {
      delete state.contentSettings.pFlags.sensitive_enabled;
    }
    return true;
  },

  'account.saveAutoDownloadSettings'({pFlags, settings}, {world, me}) {
    const preset = pFlags?.low ? 'low' : pFlags?.high ? 'high' : 'medium';
    settingsState(world, me).autoDownloadSettings[preset] = settings;
    return true;
  },

  'account.getAutoDownloadSettings'(params, {world, me}) {
    return settingsState(world, me).autoDownloadSettings;
  },

  'contacts.exportContactToken'(params, {world, me}) {
    const state = settingsState(world, me);
    state.contactToken ??= {
      _: 'exportedContactToken',
      url: `https://t.me/contact/token_${me}`,
      expires: world.now + 900
    };
    return state.contactToken;
  },

  'messages.setDefaultHistoryTTL'({period}, {world, me, error}) {
    if(period < 0) {
      throw error('TTL_PERIOD_INVALID');
    }
    settingsState(world, me).defaultHistoryTTL = period;
    return true;
  },

  'help.getTimezonesList'() {
    return {
      _: 'help.timezonesList',
      timezones: [{_: 'timezone', id: 'UTC', name: 'UTC', utc_offset: 0}],
      hash: 1
    };
  },

  'account.toggleUsername'({username, active}, {world, me, error}) {
    const user = world.users.get(me);
    const entry = user.usernames?.find((item) => item.username === username);
    if(!entry) {
      throw error('USERNAME_INVALID');
    }
    entry.pFlags = {...entry.pFlags, active: !!active};
    if(!active) {
      delete entry.pFlags.active;
    }
    world.publish(me, {
      _: 'updateUserName',
      user_id: me,
      first_name: user.firstName,
      last_name: user.lastName || '',
      usernames: user.usernames
    });
    return true;
  },

  'account.reorderUsernames'({order}, {world, me, error}) {
    const user = world.users.get(me);
    if(!user.usernames?.length || !Array.isArray(order)) {
      throw error('ORDER_INVALID');
    }
    const byName = new Map(user.usernames.map((item) => [item.username, item]));
    const activeOrdered = order.map((name) => byName.get(name)).filter(Boolean);
    if(activeOrdered.length !== order.length) {
      throw error('ORDER_INVALID');
    }
    const inactive = user.usernames.filter((item) => !item.pFlags?.active);
    user.usernames = [...activeOrdered, ...inactive];
    return true;
  },

  'account.updatePersonalChannel'({channel}, {world, me, error}) {
    const state = settingsState(world, me);
    if(channel?._ === 'inputChannelEmpty') {
      state.personalChannelId = undefined;
      return true;
    }
    const peer = world.peerFromInput(me, channel, error);
    state.personalChannelId = peer.channel_id;
    return true;
  }
};
