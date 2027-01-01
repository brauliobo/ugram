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
  }
};
