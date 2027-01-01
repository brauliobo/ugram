import account from './account';
import stickers from './stickers';
import users from './users';
import {notifyPeerKey, settingsState, userFullSettings} from '../world/settings';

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

  'account.getGlobalPrivacySettings'(params, {world, me}) {
    return settingsState(world, me).globalPrivacy;
  },

  'account.getNotifySettings'({peer}, {world, me}) {
    const key = notifyPeerKey(peer);
    return settingsState(world, me).notifySettings.get(key) ?? {_: 'peerNotifySettings', pFlags: {}};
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
      ...world.peersIn(me, rules)
    };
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

  'account.getConnectedBots'(params, {world, me}) {
    const bot = settingsState(world, me).connectedBot;
    if(!bot) {
      return {_: 'account.connectedBots', connected_bots: [], users: []};
    }
    const recipients = bot.recipients;
    const usersList = [world.userView(me, bot.bot_id), ...world.peersIn(me, recipients).users];
    return {
      _: 'account.connectedBots',
      connected_bots: [bot],
      users: usersList
    };
  },

  'account.getBusinessChatLinks'(params, {world, me}) {
    return {
      _: 'account.businessChatLinks',
      links: settingsState(world, me).businessChatLinks,
      chats: [],
      users: []
    };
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

  'messages.getMyStickers'(params, {world, me}) {
    const myStickers = settingsState(world, me).myStickers;
    return {_: 'messages.myStickers', count: myStickers.length, sets: myStickers};
  },

  'messages.getQuickReplies'(params, {world, me}) {
    const state = settingsState(world, me);
    const messages = [...state.quickReplyMessages.values()].map((msg) => world.messageView(me, msg));
    return {
      _: 'messages.quickReplies',
      quick_replies: state.quickReplies,
      messages,
      chats: [],
      users: []
    };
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
  }
};
