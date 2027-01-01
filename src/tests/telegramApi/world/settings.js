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

/** Per-account settings, privacy, notifications, stars and business state (stored on `world.account(userId)`). */
export function settingsState(world, userId) {
  const account = world.account(userId);
  let state = account.settings;
  if(!state) {
    state = {
      about: '',
      birthday: undefined,
      personalChannelId: undefined,
      photos: [],
      fallbackPhoto: undefined,
      uploadedParts: new Map(),
      starsBalance: 0,
      starsTransactions: [],
      starsTonBalance: 0,
      starsTonTransactions: [],
      authorizations: [],
      authorizationTtlDays: 180,
      webAuthorizations: [],
      passkeys: [],
      blocked: [],
      privacy: new Map(),
      globalPrivacy: {_: 'globalPrivacySettings', pFlags: {}},
      contentSettings: {_: 'account.contentSettings', pFlags: {}},
      notifySettings: new Map(),
      reactionsNotifySettings: {
        _: 'reactionsNotifySettings',
        pFlags: {},
        messages_notify_from: {_: 'reactionNotificationsFromContacts'},
        stories_notify_from: {_: 'reactionNotificationsFromContacts'},
        sound: {_: 'notificationSoundDefault'},
        show_previews: true
      },
      contactSignUpSilent: false,
      savedRingtones: [],
      registeredDevices: [],
      defaultHistoryTTL: 0,
      dialogFilters: [{_: 'dialogFilterDefault'}],
      suggestedDialogFilters: [],
      themes: [],
      wallPapers: [],
      stickerSets: [],
      myStickers: [],
      quickReplies: [],
      quickReplyMessages: new Map(),
      businessChatLinks: [],
      connectedBot: undefined,
      pausedBotPeers: new Set(),
      pendingBotReview: undefined,
      pendingSuggestions: [],
      dismissedSuggestions: [],
      appConfig: {},
      contactBirthdays: [],
      searchPostsFlood: undefined,
      businessIntro: undefined,
      businessWorkHours: undefined,
      businessLocation: undefined,
      businessGreetingMessage: undefined,
      businessAwayMessage: undefined,
      contactToken: undefined,
      premiumPromo: {
        status_text: 'Upgrade to Telegram Premium',
        status_entities: [],
        video_sections: [],
        videos: [],
        period_options: [{
          _: 'premiumSubscriptionOption',
          pFlags: {},
          months: 12,
          currency: 'USD',
          amount: 3599,
          bot_url: 'https://t.me/PremiumBot'
        }],
        users: []
      },
      autoDownloadSettings: {
        _: 'account.autoDownloadSettings',
        low: {...DEFAULT_AUTO_DOWNLOAD},
        medium: {...DEFAULT_AUTO_DOWNLOAD},
        high: {...DEFAULT_AUTO_DOWNLOAD}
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
  const pngBytes = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
    0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41,
    0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
    0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d,
    0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
    0x44, 0xae, 0x42, 0x60, 0x82
  ]);
  const doc = world.files.document({
    mimeType: 'image/png',
    bytes: pngBytes,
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

export function notifyPeerKey(peer) {
  if(!peer) return 'inputNotifyUsers';
  if(peer._ === 'inputNotifyPeer') {
    const p = peer.peer;
    if(!p) return 'inputNotifyPeer';
    if(p.user_id) return `peer:user:${p.user_id}`;
    if(p.chat_id) return `peer:chat:${p.chat_id}`;
    if(p.channel_id) return `peer:channel:${p.channel_id}`;
    return 'peer:self';
  }
  if(peer._ === 'inputNotifyForumTopic') {
    return `topic:${peer.peer?.channel_id}:${peer.top_msg_id}`;
  }
  return peer._;
}

export function userFullSettings(world, userId) {
  const state = settingsState(world, userId);
  return {
    ...(state.about && {about: state.about}),
    ...(state.birthday && {birthday: state.birthday}),
    ...(state.personalChannelId && {personal_channel_id: state.personalChannelId}),
    ...(state.photos[0] && {profile_photo: state.photos[0]}),
    ...(state.fallbackPhoto && {fallback_photo: state.fallbackPhoto}),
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

export function settingsUserView(world, viewerId, user, view) {
  if(!user) return view;
  const state = world.account(user.id).settings;
  const photo = user.photo ?? (state?.photos[0] ? {
    _: 'userProfilePhoto',
    pFlags: {},
    photo_id: state.photos[0].id,
    dc_id: state.photos[0].dc_id
  } : undefined);
  return {
    ...view,
    pFlags: {
      ...view.pFlags,
      ...(user.premium && {premium: true}),
      ...(user.botBusiness && {bot_business: true}),
      ...(user.botCanEdit && {bot_can_edit: true})
    },
    ...(photo && {photo}),
    ...(user.usernames?.length && {usernames: user.usernames}),
    ...(user.color && {color: user.color}),
    ...(user.profile_color && {profile_color: user.profile_color})
  };
}
