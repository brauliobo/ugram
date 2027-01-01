import {makePng} from './mediaBytes';

const DEFAULT_AUTO_DOWNLOAD = {
  _: 'autoDownloadSettings',
  pFlags: {},
  photo_size_max: 10485760,
  video_size_max: 10485760,
  file_size_max: 3145728,
  video_upload_maxbitrate: 100,
  small_queue_active_operations_max: 2,
  large_queue_active_operations_max: 2
};

export function settingsState(world, userId) {
  const account = world.account(userId);
  let state = account.settings;
  if(!state) {
    state = {
      personalChannelId: undefined,
      webAuthorizations: [],
      passkeys: [],
      privacy: new Map(),
      contentSettings: {_: 'account.contentSettings', pFlags: {}},
      reactionsNotifySettings: {
        _: 'reactionsNotifySettings',
        pFlags: {},
        messages_notify_from: {_: 'reactionNotificationsFromContacts'},
        stories_notify_from: {_: 'reactionNotificationsFromContacts'},
        sound: {_: 'notificationSoundDefault'},
        show_previews: true
      },
      contactSignUpSilent: false,
      defaultHistoryTTL: 0,
      themes: [],
      businessChatLinks: [],
      connectedBot: undefined,
      pausedBotPeers: new Set(),
      pendingBotReview: undefined,
      contactBirthdays: [],
      businessIntro: undefined,
      businessWorkHours: undefined,
      businessLocation: undefined,
      businessGreetingMessage: undefined,
      businessAwayMessage: undefined,
      contactToken: undefined,
      autoDownloadSettings: {
        _: 'account.autoDownloadSettings',
        low: structuredClone(DEFAULT_AUTO_DOWNLOAD),
        medium: structuredClone(DEFAULT_AUTO_DOWNLOAD),
        high: structuredClone(DEFAULT_AUTO_DOWNLOAD)
      }
    };
    account.settings = state;
  }
  return state;
}

export function setPrivacyRule(world, userId, key, rules) {
  settingsState(world, userId).privacy.set(key, rules);
}

export function defaultSampleWallPapers(world) {
  const doc = world.files.document({
    mimeType: 'image/png',
    bytes: makePng({width: 1, height: 1}),
    attributes: [
      {_: 'documentAttributeFilename', file_name: 'sunset.png'},
      {_: 'documentAttributeImageSize', w: 1, h: 1}
    ]
  });
  return [{
    _: 'wallPaper',
    id: 2001,
    access_hash: 2001,
    slug: 'sunset-sample',
    document: doc,
    pFlags: {}
  }, {
    _: 'wallPaperNoFile',
    id: 2002,
    pFlags: {},
    settings: {
      _: 'wallPaperSettings',
      pFlags: {},
      background_color: 0xd4e6f1,
      second_background_color: 0xaed6f1,
      rotation: 0
    }
  }];
}

export function defaultSampleThemes() {
  return [{
    _: 'theme',
    pFlags: {default: true},
    id: 101,
    access_hash: 101,
    slug: 'ocean',
    title: 'Ocean',
    settings: [{
      _: 'themeSettings',
      pFlags: {},
      base_theme: {_: 'baseThemeClassic'},
      accent_color: 0x2481cc,
      wallpaper: {
        _: 'wallPaperNoFile',
        id: 1011,
        pFlags: {default: true},
        settings: {
          _: 'wallPaperSettings',
          pFlags: {},
          background_color: 0xd4e6f1,
          second_background_color: 0xaed6f1,
          rotation: 0
        }
      }
    }, {
      _: 'themeSettings',
      pFlags: {},
      base_theme: {_: 'baseThemeNight'},
      accent_color: 0x64b5f6,
      wallpaper: {
        _: 'wallPaperNoFile',
        id: 1012,
        pFlags: {default: true, dark: true},
        settings: {
          _: 'wallPaperSettings',
          pFlags: {},
          background_color: 0x102027,
          second_background_color: 0x1c313a,
          rotation: 0
        }
      }
    }]
  }];
}

export function userFullSettings(world, userId) {
  const state = settingsState(world, userId);
  return {
    ...(state.personalChannelId && {personal_channel_id: state.personalChannelId}),
    ...(state.businessIntro && {business_intro: state.businessIntro}),
    ...(state.businessWorkHours && {business_work_hours: state.businessWorkHours}),
    ...(state.businessLocation && {business_location: state.businessLocation}),
    ...(state.businessGreetingMessage && {business_greeting_message: state.businessGreetingMessage}),
    ...(state.businessAwayMessage && {business_away_message: state.businessAwayMessage})
  };
}

export function connectedBotPeerSettings(world, me, peer) {
  const state = settingsState(world, me);
  const bot = state.connectedBot;
  if(!bot || peer?._ !== 'peerUser' || peer.user_id === me) {
    return {_: 'peerSettings', pFlags: {}};
  }
  const targetUser = world.users.get(peer.user_id);
  if(!targetUser || targetUser.bot) {
    return {_: 'peerSettings', pFlags: {}};
  }
  const recipients = bot.recipients || {pFlags: {}};
  const uid = peer.user_id;
  let active = false;
  if(recipients.pFlags?.exclude_selected) {
    active = !(recipients.users || []).includes(uid);
  } else {
    const isContact = world.users.get(me)?.contacts.has(uid);
    const matchesCategory = (recipients.pFlags?.contacts && isContact) ||
      (recipients.pFlags?.non_contacts && !isContact) ||
      recipients.pFlags?.existing_chats ||
      recipients.pFlags?.new_chats;
    const included = (recipients.users || []).includes(uid) || matchesCategory;
    const excluded = (recipients.exclude_users || []).includes(uid);
    active = included && !excluded;
  }
  if(!active) {
    return {_: 'peerSettings', pFlags: {}};
  }
  const botUser = world.users.get(bot.bot_id);
  const paused = state.pausedBotPeers.has(uid);
  const canReply = !paused && !!bot.rights?.pFlags?.reply;
  return {
    _: 'peerSettings',
    pFlags: {
      ...(paused && {business_bot_paused: true}),
      ...(canReply && {business_bot_can_reply: true})
    },
    business_bot_id: bot.bot_id,
    business_bot_manage_url: `https://t.me/${botUser?.username || 'bot'}?start=biz`
  };
}
