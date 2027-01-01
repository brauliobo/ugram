import account from './account';
import stickers from './stickers';
import upload from './upload';
import users from './users';
import {notifyPeerKey, settingsState, userFullSettings} from '../world/settings';

const USERNAME_RE = /^[a-zA-Z][a-zA-Z0-9_]{3,31}$/;

function isUsernameTaken(world, me, username) {
  const target = username.toLowerCase();
  for(const user of world.users.values()) {
    if(user.id !== me && user.username?.toLowerCase() === target) {
      return true;
    }
  }
  for(const chat of world.chats.values()) {
    if(chat.username?.toLowerCase() === target) {
      return true;
    }
  }
  return false;
}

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

function toOutputNotifyPeer(world, me, input, error) {
  switch(input?._) {
    case 'inputNotifyUsers': return {_: 'notifyUsers'};
    case 'inputNotifyChats': return {_: 'notifyChats'};
    case 'inputNotifyBroadcasts': return {_: 'notifyBroadcasts'};
    case 'inputNotifyPeer': return {_: 'notifyPeer', peer: world.peerFromInput(me, input.peer, error)};
    case 'inputNotifyForumTopic': return {_: 'notifyForumTopic', peer: world.peerFromInput(me, input.peer, error), top_msg_id: input.top_msg_id};
    default: throw error('PEER_ID_INVALID');
  }
}

function toPeerNotifySettings(settings = {}) {
  return {
    _: 'peerNotifySettings',
    pFlags: {},
    ...(settings.show_previews !== undefined && {show_previews: settings.show_previews}),
    ...(settings.silent !== undefined && {silent: settings.silent}),
    ...(settings.mute_until !== undefined && {mute_until: settings.mute_until}),
    ...(settings.sound && {other_sound: settings.sound, ios_sound: settings.sound, android_sound: settings.sound}),
    ...(settings.stories_muted !== undefined && {stories_muted: settings.stories_muted}),
    ...(settings.stories_hide_sender !== undefined && {stories_hide_sender: settings.stories_hide_sender}),
    ...(settings.stories_sound && {stories_other_sound: settings.stories_sound})
  };
}

function activeUsernamesPayload(user) {
  if(user.usernames?.length) {
    return user.usernames;
  }
  return user.username ? [{_: 'username', pFlags: {editable: true, active: true}, username: user.username}] : [];
}

function assembleUploadedParts(state, fileId) {
  const parts = state.uploadedParts.get(String(fileId));
  if(!parts?.size) {
    return new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  }
  const ordered = [...parts.entries()].sort((a, b) => a[0] - b[0]).map(([, bytes]) => bytes);
  const total = ordered.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for(const chunk of ordered) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  state.uploadedParts.delete(String(fileId));
  return out;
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

const DEFAULT_TYPE_NOTIFY_SETTINGS = {_: 'peerNotifySettings', pFlags: {}, show_previews: true, silent: false, mute_until: 0};
const NOTIFY_TYPE_PEERS = new Set(['inputNotifyUsers', 'inputNotifyChats', 'inputNotifyBroadcasts']);

export default {
  'users.getFullUser'(params, context) {
    const result = users['users.getFullUser'](params, context);
    const userId = result.full_user.id;
    Object.assign(result.full_user, userFullSettings(context.world, userId));
    return result;
  },

  'account.getAuthorizations'(params, context) {
    const result = account['account.getAuthorizations'](params, context);
    const state = settingsState(context.world, context.me);
    return {
      ...result,
      authorization_ttl_days: state.authorizationTtlDays,
      authorizations: [...result.authorizations, ...state.authorizations]
    };
  },

  'account.changeAuthorizationSettings'({pFlags, hash}, {world, me}) {
    const state = settingsState(world, me);
    const item = state.authorizations.find((auth) => String(auth.hash) === String(hash));
    if(item && pFlags?.confirmed) {
      delete item.pFlags?.unconfirmed;
    }
    return true;
  },

  'account.resetAuthorization'({hash}, {world, me}) {
    const state = settingsState(world, me);
    state.authorizations = state.authorizations.filter((auth) => String(auth.hash) !== String(hash));
    return true;
  },

  'users.suggestBirthday'({id, birthday}, {world, me, server, error}) {
    const targetPeer = world.peerFromInput(me, id, error);
    const sent = world.send(me, targetPeer, {
      action: {_: 'messageActionSuggestBirthday', birthday}
    });
    return server.updates(me, [{_: 'updateNewMessage', message: sent.message, pts: sent.pts, pts_count: 1}]);
  },

  'account.getGlobalPrivacySettings'(params, {world, me}) {
    return settingsState(world, me).globalPrivacy;
  },

  'account.getNotifySettings'({peer}, {world, me}) {
    const key = notifyPeerKey(peer);
    const existing = settingsState(world, me).notifySettings.get(key);
    if(existing) {
      return existing;
    }
    return NOTIFY_TYPE_PEERS.has(peer?._) ? {...DEFAULT_TYPE_NOTIFY_SETTINGS, pFlags: {}} : {_: 'peerNotifySettings', pFlags: {}};
  },

  'account.updateNotifySettings'({peer, settings}, {world, me, error}) {
    const outputPeer = toOutputNotifyPeer(world, me, peer, error);
    const stored = toPeerNotifySettings(settings);
    const state = settingsState(world, me);
    state.notifySettings.set(notifyPeerKey(peer), stored);
    if(outputPeer._ === 'notifyPeer') {
      state.notifyExceptionPeers ??= new Map();
      state.notifyExceptionPeers.set(notifyPeerKey(peer), outputPeer);
    }
    world.publish(me, {_: 'updateNotifySettings', peer: outputPeer, notify_settings: stored});
    return true;
  },

  'account.getNotifyExceptions'(params, {world, me, server}) {
    const state = settingsState(world, me);
    const updates = [];
    for(const [key, peer] of state.notifyExceptionPeers ?? []) {
      const notify_settings = state.notifySettings.get(key);
      if(notify_settings) {
        updates.push({_: 'updateNotifySettings', peer, notify_settings});
      }
    }
    return server.updates(me, updates);
  },

  'account.resetNotifySettings'(params, {world, me}) {
    const state = settingsState(world, me);
    state.notifySettings.clear();
    state.notifyExceptionPeers?.clear();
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
    const state = settingsState(world, me);
    const bytes = assembleUploadedParts(state, file?.id);
    const doc = world.files.document({
      mimeType: mime_type || 'audio/ogg',
      bytes,
      attributes: [
        {_: 'documentAttributeFilename', file_name: file_name || 'ringtone.mp3'},
        {_: 'documentAttributeAudio', pFlags: {}, duration: 2}
      ]
    });
    state.savedRingtones.unshift(doc);
    world.publish(me, {_: 'updateSavedRingtones'});
    return doc;
  },

  'account.saveRingtone'({id, unsave}, {world, me}) {
    const state = settingsState(world, me);
    if(unsave) {
      state.savedRingtones = state.savedRingtones.filter((doc) => String(doc.id) !== String(id?.id));
      world.publish(me, {_: 'updateSavedRingtones'});
    }
    return {_: 'account.savedRingtone'};
  },

  'account.registerDevice'({token}, {world, me}) {
    const state = settingsState(world, me);
    if(!state.registeredDevices.includes(token)) {
      state.registeredDevices.push(token);
    }
    return true;
  },

  'account.unregisterDevice'({token}, {world, me}) {
    const state = settingsState(world, me);
    state.registeredDevices = state.registeredDevices.filter((item) => item !== token);
    return true;
  },

  'account.getThemes'(params, {world, me}) {
    return {_: 'account.themes', hash: 0, themes: settingsState(world, me).themes};
  },

  'account.getChatThemes'(params, {world, me}) {
    return {_: 'account.themes', hash: 0, themes: settingsState(world, me).themes};
  },

  'account.getWallPapers'(params, {world, me}) {
    return {_: 'account.wallPapers', hash: 0, wallpapers: settingsState(world, me).wallPapers};
  },

  'account.getWallPaper'({wallpaper}, {world, me, error}) {
    const state = settingsState(world, me);
    const found = state.wallPapers.find((item) => {
      if(wallpaper?._ === 'inputWallPaperSlug') return item.slug === wallpaper.slug;
      return String(item.id) === String(wallpaper?.id);
    });
    if(!found) {
      throw error('WALLPAPER_INVALID');
    }
    return found;
  },

  'account.uploadWallPaper'({file, mime_type, settings}, {world, me}) {
    const state = settingsState(world, me);
    const bytes = assembleUploadedParts(state, file?.id);
    const doc = world.files.document({
      mimeType: mime_type || 'image/jpeg',
      bytes,
      attributes: [
        {_: 'documentAttributeFilename', file_name: file?.name || 'wallpaper.jpg'},
        {_: 'documentAttributeImageSize', w: 1, h: 1}
      ]
    });
    const id = 3000 + state.wallPapers.length + 1;
    const wp = {
      _: 'wallPaper',
      id,
      access_hash: id * 7919,
      slug: `uploaded-${id}`,
      document: doc,
      pFlags: {creator: true},
      ...(settings && {settings})
    };
    state.wallPapers.unshift(wp);
    return wp;
  },

  'account.installWallPaper'() {
    return true;
  },

  'account.saveWallPaper'() {
    return true;
  },

  'account.resetWallPapers'() {
    return true;
  },

  'account.installTheme'() {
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

  'account.getContentSettings'(params, {world, me}) {
    return settingsState(world, me).contentSettings;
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

  'account.setGlobalPrivacySettings'({settings}, {world, me, error}) {
    const user = world.users.get(me);
    const wantsPremium = !!settings?.pFlags?.new_noncontact_peers_require_premium ||
      !!Number(settings?.noncontact_peers_paid_stars || 0) ||
      !!settings?.disallowed_gifts ||
      !!settings?.pFlags?.display_gifts_button;
    if(wantsPremium && !user.premium) {
      throw error('PREMIUM_ACCOUNT_REQUIRED');
    }
    const state = settingsState(world, me);
    state.globalPrivacy = settings;
    return state.globalPrivacy;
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

  'account.getReactionsNotifySettings'(params, {world, me}) {
    return settingsState(world, me).reactionsNotifySettings;
  },

  'account.getContactSignUpNotification'(params, {world, me}) {
    return settingsState(world, me).contactSignUpSilent;
  },

  'account.getSavedRingtones'(params, {world, me}) {
    return {_: 'account.savedRingtones', hash: 0, ringtones: settingsState(world, me).savedRingtones};
  },

  'account.getWebAuthorizations'(params, {world, me}) {
    const authorizations = settingsState(world, me).webAuthorizations;
    return {_: 'account.webAuthorizations', authorizations, users: []};
  },

  'account.getPasskeys'(params, {world, me}) {
    return {_: 'account.passkeys', passkeys: settingsState(world, me).passkeys};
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

  'contacts.resolveUsername'({username}, {world, me, error}) {
    const target = String(username || '').toLowerCase();
    for(const user of world.users.values()) {
      if(user.username?.toLowerCase() === target || user.usernames?.some((u) => u.pFlags?.active && u.username.toLowerCase() === target)) {
        return {_: 'contacts.resolvedPeer', peer: {_: 'peerUser', user_id: user.id}, chats: [], users: [world.userView(me, user.id)]};
      }
    }
    for(const chat of world.chats.values()) {
      if(chat.username?.toLowerCase() === target) {
        return {_: 'contacts.resolvedPeer', peer: chat.peer, chats: [world.chatView(me, chat.id)], users: []};
      }
    }
    throw error('USERNAME_NOT_OCCUPIED');
  },

  'contacts.getBlocked'(params, {world, me}) {
    const blockedIds = settingsState(world, me).blocked;
    return {
      _: 'contacts.blocked',
      blocked: blockedIds.map((id) => ({_: 'peerBlocked', peer_id: {_: 'peerUser', user_id: id}, date: world.now})),
      chats: [],
      users: blockedIds.map((id) => world.userView(me, id))
    };
  },

  'messages.getDefaultHistoryTTL'(params, {world, me}) {
    return {_: 'defaultHistoryTTL', period: settingsState(world, me).defaultHistoryTTL};
  },

  'messages.setDefaultHistoryTTL'({period}, {world, me, error}) {
    if(period < 0) {
      throw error('TTL_PERIOD_INVALID');
    }
    settingsState(world, me).defaultHistoryTTL = period;
    return true;
  },

  'messages.setHistoryTTL'({peer, period}, {world, me, error, server}) {
    if(period < 0) {
      throw error('TTL_PERIOD_INVALID');
    }
    const target = world.peerFromInput(me, peer, error);
    const current = world.dialogState(me, target).ttlPeriod ?? 0;
    if(current === period) {
      throw error('CHAT_NOT_MODIFIED');
    }
    for(const [userId, boxPeer] of world.recipients(me, target)) {
      world.dialogState(userId, boxPeer).ttlPeriod = period;
    }
    const {message, pts} = world.send(me, target, {
      action: {_: 'messageActionSetMessagesTTL', period, pFlags: {}}
    });
    const ttlUpdate = {
      _: 'updatePeerHistoryTTL',
      pFlags: {},
      peer: target,
      ...(period && {ttl_period: period})
    };
    const msgUpdate = {_: 'updateNewMessage', message, pts, pts_count: 1};
    world.publish(me, ttlUpdate);
    return server.updates(me, [ttlUpdate, msgUpdate]);
  },

  'messages.getStickerSet'(params, context) {
    const result = stickers['messages.getStickerSet'](params, context);
    if(params.stickerset?._ === 'inputStickerSetAnimatedEmoji' && !result.documents.length) {
      const doc = context.world.files.sticker('🏠');
      return {
        ...result,
        set: {...result.set, count: 1},
        packs: [{_: 'stickerPack', emoticon: '🏠', documents: [doc.id]}],
        documents: [doc]
      };
    }
    return result;
  },

  'messages.getAllStickers'(params, {world, me}) {
    return {_: 'messages.allStickers', hash: 0, sets: settingsState(world, me).stickerSets};
  },

  'messages.getRecentStickers'() {
    return {_: 'messages.recentStickers', hash: 0, packs: [], stickers: [], dates: []};
  },

  'messages.getMyStickers'(params, {world, me}) {
    const myStickers = settingsState(world, me).myStickers;
    return {_: 'messages.myStickers', count: myStickers.length, sets: myStickers};
  },

  'messages.getSuggestedDialogFilters'(params, {world, me}) {
    return settingsState(world, me).suggestedDialogFilters;
  },

  'payments.getStarsStatus'({pFlags}, {world, me}) {
    const state = settingsState(world, me);
    const ton = !!pFlags?.ton;
    return {
      _: 'payments.starsStatus',
      pFlags: {},
      balance: ton ?
        {_: 'starsTonAmount', amount: state.starsTonBalance} :
        {_: 'starsAmount', amount: state.starsBalance, nanos: 0},
      chats: [],
      users: []
    };
  },

  'payments.getStarsTransactions'({pFlags}, {world, me}) {
    const state = settingsState(world, me);
    const ton = !!pFlags?.ton;
    const history = ton ? state.starsTonTransactions : state.starsTransactions;
    return {
      _: 'payments.starsStatus',
      pFlags: {},
      balance: ton ?
        {_: 'starsTonAmount', amount: state.starsTonBalance} :
        {_: 'starsAmount', amount: state.starsBalance, nanos: 0},
      history,
      chats: [],
      users: []
    };
  },

  'payments.getStarGifts'() {
    return {_: 'payments.starGifts', hash: 0, gifts: [], chats: [], users: []};
  },

  'help.getPremiumPromo'(params, {world, me}) {
    return {
      _: 'help.premiumPromo',
      ...settingsState(world, me).premiumPromo
    };
  },

  'help.getTimezonesList'() {
    return {
      _: 'help.timezonesList',
      timezones: [{_: 'timezone', id: 'UTC', name: 'UTC', utc_offset: 0}],
      hash: 1
    };
  },

  'account.updateProfile'({first_name, last_name, about}, {world, me, error}) {
    const user = world.users.get(me);
    const state = settingsState(world, me);
    if(first_name !== undefined) {
      if(!first_name.trim()) {
        throw error('FIRSTNAME_INVALID');
      }
      user.firstName = first_name;
    }
    if(last_name !== undefined) {
      user.lastName = last_name || undefined;
    }
    if(about !== undefined) {
      const limit = user.premium ? 140 : 70;
      if(about.length > limit) {
        throw error('ABOUT_TOO_LONG');
      }
      state.about = about;
    }
    world.publish(me, {
      _: 'updateUserName',
      user_id: me,
      first_name: user.firstName,
      last_name: user.lastName || '',
      usernames: activeUsernamesPayload(user)
    });
    return world.userView(me, me);
  },

  'account.checkUsername'({username}, {world, me, error}) {
    if(!USERNAME_RE.test(username) || username.endsWith('_') || username.includes('__')) {
      throw error('USERNAME_INVALID');
    }
    return !isUsernameTaken(world, me, username);
  },

  'account.updateUsername'({username}, {world, me, error}) {
    const user = world.users.get(me);
    if(username) {
      if(!USERNAME_RE.test(username) || username.endsWith('_') || username.includes('__')) {
        throw error('USERNAME_INVALID');
      }
      if(isUsernameTaken(world, me, username)) {
        throw error('USERNAME_OCCUPIED');
      }
    }
    user.username = username || undefined;
    if(user.usernames?.length) {
      const idx = user.usernames.findIndex((item) => item.pFlags?.editable);
      if(username) {
        const entry = {_: 'username', pFlags: {editable: true, active: true}, username};
        if(idx >= 0) user.usernames[idx] = entry;
        else user.usernames.unshift(entry);
      } else if(idx >= 0) {
        user.usernames.splice(idx, 1);
      }
    }
    world.publish(me, {
      _: 'updateUserName',
      user_id: me,
      first_name: user.firstName,
      last_name: user.lastName || '',
      usernames: activeUsernamesPayload(user)
    });
    return world.userView(me, me);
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
      usernames: activeUsernamesPayload(user)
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

  'account.updateBirthday'({birthday}, {world, me, error}) {
    if(birthday && (birthday.month < 1 || birthday.month > 12 || birthday.day < 1 || birthday.day > 31)) {
      throw error('BIRTHDAY_INVALID');
    }
    settingsState(world, me).birthday = birthday || undefined;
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
  },

  'channels.getAdminedPublicChannels'({pFlags}, {world, me}) {
    const chats = [...world.chats.values()]
    .filter((chat) => chat.kind === 'channel' && chat.creatorId === me && (chat.username || pFlags?.for_personal))
    .map((chat) => world.chatView(me, chat.id));
    return {_: 'messages.chats', chats};
  },

  'upload.saveFilePart'({file_id, file_part, bytes}, {world, me}) {
    const state = settingsState(world, me);
    const key = String(file_id);
    let parts = state.uploadedParts.get(key);
    if(!parts) {
      parts = new Map();
      state.uploadedParts.set(key, parts);
    }
    parts.set(file_part, new Uint8Array(bytes));
    return true;
  },

  'upload.getFile'(params, context) {
    const {location, offset, limit} = params;
    const {world, me, error} = context;
    if(location?._ === 'inputPeerPhotoFileLocation') {
      const resolved = world.peerFromInput(me, location.peer, error);
      if(resolved.user_id) {
        const state = settingsState(world, resolved.user_id);
        const entry = state.photos.find((item) => String(item.id) === String(location.photo_id));
        if(entry?._bytes) {
          return {
            _: 'upload.file',
            type: {_: 'storage.filePng'},
            mtime: world.now,
            bytes: entry._bytes.slice(Number(offset), Number(offset) + limit)
          };
        }
      }
    }
    if(location?._ === 'inputPhotoFileLocation') {
      for(const userId of world.users.keys()) {
        const state = settingsState(world, userId);
        const entry = state.photos.find((item) => String(item.id) === String(location.id)) ||
          (state.fallbackPhoto && String(state.fallbackPhoto.id) === String(location.id) ? state.fallbackPhoto : undefined);
        if(entry?._bytes) {
          return {
            _: 'upload.file',
            type: {_: 'storage.filePng'},
            mtime: world.now,
            bytes: entry._bytes.slice(Number(offset), Number(offset) + limit)
          };
        }
      }
    }
    return upload['upload.getFile'](params, context);
  },

  'photos.uploadProfilePhoto'({file, bot, pFlags}, {world, me, error}) {
    const targetUserId = bot ? world.peerFromInput(me, bot, error).user_id : me;
    const uploaderState = settingsState(world, me);
    const targetState = settingsState(world, targetUserId);
    const user = world.users.get(targetUserId);
    const bytes = assembleUploadedParts(uploaderState, file?.id);
    const photoId = targetState.photos.length + 700001;
    const photo = {
      _: 'photo',
      pFlags: {},
      id: photoId,
      access_hash: photoId * 7919,
      file_reference: Uint8Array.from(`photo-${photoId}`, (char) => char.charCodeAt(0)),
      date: ++world.now,
      sizes: [
        {_: 'photoSize', type: 'a', w: 160, h: 160, size: bytes.length},
        {_: 'photoSize', type: 'c', w: 640, h: 640, size: bytes.length}
      ],
      dc_id: 2
    };
    Object.defineProperty(photo, '_bytes', {value: bytes, enumerable: false});
    if(pFlags?.fallback) {
      targetState.fallbackPhoto = photo;
    } else {
      targetState.photos.unshift(photo);
      user.photo = {_: 'userProfilePhoto', pFlags: {}, photo_id: photoId, dc_id: 2};
    }
    world.publish(me, {_: 'updateUser', user_id: targetUserId});
    return {
      _: 'photos.photo',
      photo,
      users: [world.userView(me, targetUserId)]
    };
  },

  'photos.updateProfilePhoto'({id, pFlags}, {world, me}) {
    const state = settingsState(world, me);
    const user = world.users.get(me);
    if(pFlags?.fallback) {
      state.fallbackPhoto = id?._ === 'inputPhotoEmpty' ? undefined : state.photos.find((p) => String(p.id) === String(id?.id));
    } else if(id?._ === 'inputPhotoEmpty') {
      user.photo = undefined;
    } else {
      const found = state.photos.find((p) => String(p.id) === String(id?.id));
      if(found) {
        user.photo = {_: 'userProfilePhoto', pFlags: {}, photo_id: found.id, dc_id: found.dc_id};
      }
    }
    world.publish(me, {_: 'updateUser', user_id: me});
    return {
      _: 'photos.photo',
      photo: state.fallbackPhoto || {_: 'photoEmpty', id: 0},
      users: [world.userView(me, me)]
    };
  },

  'photos.getUserPhotos'({user_id}, {world, me, error}) {
    const targetId = world.peerFromInput(me, user_id, error).user_id;
    const state = settingsState(world, targetId);
    return {
      _: 'photos.photos',
      photos: state.photos,
      users: [world.userView(me, targetId)]
    };
  },

  'photos.deletePhotos'({id}, {world, me}) {
    const state = settingsState(world, me);
    const user = world.users.get(me);
    const toDelete = new Set((id || []).map((item) => String(item.id)));
    const deleted = state.photos
    .filter((photo) => toDelete.has(String(photo.id)))
    .map((photo) => photo.id);
    state.photos = state.photos.filter((photo) => !toDelete.has(String(photo.id)));
    if(user.photo && toDelete.has(String(user.photo.photo_id))) {
      const next = state.photos[0];
      user.photo = next ? {_: 'userProfilePhoto', pFlags: {}, photo_id: next.id, dc_id: next.dc_id} : undefined;
    }
    return deleted;
  }
};
