/** Documented errors of the settings, privacy, notifications, business and bot methods (core.telegram.org/api/errors). */
export const SETTINGS_ERRORS = {
  'account.getPrivacy': {
    PRIVACY_KEY_INVALID: 400
  },
  'account.setPrivacy': {
    PRIVACY_KEY_INVALID: 400,
    PREMIUM_ACCOUNT_REQUIRED: 403
  },
  'account.setGlobalPrivacySettings': {
    PREMIUM_ACCOUNT_REQUIRED: 403
  },
  'account.updateProfile': {
    ABOUT_TOO_LONG: 400,
    FIRSTNAME_INVALID: 400
  },
  'account.checkUsername': {
    USERNAME_INVALID: 400,
    USERNAME_OCCUPIED: 400,
    USERNAME_PURCHASE_AVAILABLE: 400
  },
  'account.updateUsername': {
    USERNAME_INVALID: 400,
    USERNAME_NOT_MODIFIED: 400,
    USERNAME_OCCUPIED: 400
  },
  'account.toggleUsername': {
    USERNAME_INVALID: 400,
    USERNAMES_ACTIVE_TOO_MUCH: 400
  },
  'account.reorderUsernames': {
    ORDER_INVALID: 400
  },
  'account.updateBirthday': {
    BIRTHDAY_INVALID: 400
  },
  'account.updatePersonalChannel': {
    CHANNEL_INVALID: 400,
    CHANNELS_ADMIN_PUBLIC_TOO_MUCH: 400
  },
  'photos.uploadProfilePhoto': {
    IMAGE_PROCESS_FAILED: 400
  },
  'contacts.resolveUsername': {
    USERNAME_INVALID: 400,
    USERNAME_NOT_OCCUPIED: 400
  },
  'account.updateNotifySettings': {
    PEER_ID_INVALID: 400
  },
  'account.uploadRingtone': {
    RINGTONE_DURATION_TOO_LONG: 400,
    RINGTONE_MIME_INVALID: 400,
    RINGTONE_SIZE_TOO_BIG: 400
  },
  'account.getWallPaper': {
    WALLPAPER_INVALID: 400
  },
  'account.updateColor': {
    PREMIUM_ACCOUNT_REQUIRED: 403
  },
  'langpack.getLangPack': {
    LANG_CODE_NOT_SUPPORTED: 400
  },
  'langpack.getDifference': {
    LANG_CODE_NOT_SUPPORTED: 400
  },
  'langpack.getLanguage': {
    LANG_CODE_NOT_SUPPORTED: 400
  },
  'messages.setDefaultHistoryTTL': {
    TTL_PERIOD_INVALID: 400
  },
  'messages.setHistoryTTL': {
    TTL_PERIOD_INVALID: 400,
    CHAT_NOT_MODIFIED: 400
  },
  'account.updateBusinessIntro': {
    PREMIUM_ACCOUNT_REQUIRED: 403
  },
  'account.updateBusinessWorkHours': {
    PREMIUM_ACCOUNT_REQUIRED: 403
  },
  'account.updateBusinessLocation': {
    BUSINESS_ADDRESS_ACTIVE: 400,
    PREMIUM_ACCOUNT_REQUIRED: 403
  },
  'account.updateBusinessGreetingMessage': {
    PREMIUM_ACCOUNT_REQUIRED: 403
  },
  'account.updateBusinessAwayMessage': {
    PREMIUM_ACCOUNT_REQUIRED: 403
  },
  'account.createBusinessChatLink': {
    PREMIUM_ACCOUNT_REQUIRED: 403
  },
  'account.editBusinessChatLink': {
    PREMIUM_ACCOUNT_REQUIRED: 403
  },
  'account.deleteBusinessChatLink': {
    PREMIUM_ACCOUNT_REQUIRED: 403
  },
  'messages.checkQuickReplyShortcut': {
    SHORTCUT_INVALID: 400,
    PREMIUM_ACCOUNT_REQUIRED: 403
  },
  'messages.editQuickReplyShortcut': {
    SHORTCUT_INVALID: 400
  },
  'account.updateConnectedBot': {
    BOT_BUSINESS_MISSING: 400,
    BOT_NOT_CONNECTED_YET: 400,
    PREMIUM_ACCOUNT_REQUIRED: 403
  },
  'account.toggleConnectedBotPaused': {
    PEER_ID_INVALID: 400
  },
  'account.disablePeerConnectedBot': {
    PEER_ID_INVALID: 400
  },
  'account.confirmBotConnection': {
    USER_ID_INVALID: 400
  },
  'bots.checkUsername': {
    USERNAME_INVALID: 400,
    USERNAME_OCCUPIED: 400
  },
  'bots.createBot': {
    USERNAME_INVALID: 400,
    USERNAME_OCCUPIED: 400,
    BOT_CREATE_LIMIT_EXCEEDED: 400
  },
  'bots.getBotInfo': {
    BOT_INVALID: 400,
    USER_BOT_INVALID: 400
  },
  'bots.setBotInfo': {
    BOT_INVALID: 400,
    USER_BOT_INVALID: 400,
    NAME_TOO_LONG: 400
  },
  'bots.toggleUsername': {
    USERNAME_INVALID: 400,
    USERNAMES_ACTIVE_TOO_MUCH: 400
  },
  'bots.reorderUsernames': {
    ORDER_INVALID: 400
  }
};
