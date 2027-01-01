export const DESKTOP_BOTTOM_BAR_LABELS = ['Contacts', 'Calls', 'Chats', 'Settings'];

export const SETTINGS_NAVIGATION_ROWS = [
  {id: 'notifications', feature: 'account.notificationsExtra', icon: 'unmute', label: 'AccountSettings.Notifications', testId: 'settings-row-notifications'},
  {id: 'data', icon: 'data', label: 'DataSettings', testId: 'settings-row-data'},
  {id: 'privacy', icon: 'lock', label: 'AccountSettings.PrivacyAndSecurity', testId: 'settings-row-privacy'},
  {id: 'general', icon: 'settings', label: 'Telegram.GeneralSettingsViewController', testId: 'settings-row-general'},
  {id: 'powerSaving', icon: 'animations', label: 'LiteMode.Title', testId: 'settings-row-power-saving'},
  {id: 'archive', icon: 'archive', label: 'ArchiveSettings', testId: 'settings-row-archive'},
  {id: 'quickReaction', feature: 'reactions', icon: 'stickers_face', label: 'DoubleTapSetting', testId: 'settings-row-quick-reaction'},
  {id: 'folders', feature: 'dialogs.folders', icon: 'folder', label: 'AccountSettings.Filters', testId: 'settings-row-folders'},
  {id: 'stickers', feature: 'stickers', icon: 'stickers_face', label: 'StickersName', testId: 'settings-row-stickers'},
  {id: 'speakers', icon: 'videocamera', label: 'AccountSettings.SpeakersAndCamera', testId: 'settings-row-speakers'},
  {id: 'language', icon: 'language', label: 'AccountSettings.Language', testId: 'settings-row-language', titleRight: 'LanguageName'},
  {id: 'keyboard', icon: 'keyboard', label: 'KeyboardShortcuts.Title', testId: 'settings-row-keyboard'}
];

export const SETTINGS_MAIN_ROWS = [
  {id: 'notifications', feature: 'account.notificationsExtra', icon: 'unmute', label: 'AccountSettings.Notifications', testId: 'settings-row-notifications'},
  {id: 'privacy', icon: 'lock', label: 'AccountSettings.PrivacyAndSecurity', testId: 'settings-row-privacy'},
  {id: 'general', icon: 'settings', label: 'Telegram.GeneralSettingsViewController', testId: 'settings-row-general'},
  {id: 'folders', feature: 'dialogs.folders', icon: 'folder', label: 'AccountSettings.Filters', testId: 'settings-row-folders'},
  {id: 'data', icon: 'data', label: 'DataSettings', testId: 'settings-row-data'},
  {id: 'changePhone', feature: 'account.phone', icon: 'phone', label: 'ChangePhoneNumber', testId: 'settings-row-change-phone'},
  {id: 'activeSessions', feature: 'account.sessions', icon: 'activesessions', label: 'Devices', testId: 'settings-row-active-sessions', special: 'activeSessions'},
  {id: 'powerSaving', icon: 'animations', label: 'LiteMode.Title', testId: 'settings-row-power-saving'},
  {id: 'language', icon: 'language', label: 'AccountSettings.Language', testId: 'settings-row-language', titleRight: 'LanguageName'}
];

export const SETTINGS_DESKTOP_ROWS = [
  {id: 'speakers', icon: 'videocamera', label: 'AccountSettings.SpeakersAndCamera', testId: 'settings-row-speakers'},
  {id: 'stickers', feature: 'stickers', icon: 'stickers_face', label: 'StickersName', testId: 'settings-row-stickers'},
  {id: 'quickReaction', feature: 'reactions', icon: 'stickers_face', label: 'DoubleTapSetting', testId: 'settings-row-quick-reaction'},
  {id: 'archive', icon: 'archive', label: 'ArchiveSettings', testId: 'settings-row-archive'},
  {id: 'keyboard', icon: 'keyboard', label: 'KeyboardShortcuts.Title', testId: 'settings-row-keyboard'},
  {id: 'support', feature: 'account.support', icon: 'help', label: 'AskAQuestion', testId: 'settings-row-support'},
  {id: 'downloads', icon: 'download', label: 'Downloads', testId: 'settings-row-downloads'}
];

export function matchesSettingsQuery(labelKeys, query, translate) {
  const normalized = String(query || '').trim().toLocaleLowerCase();
  if(!normalized) {
    return true;
  }
  return labelKeys.some((key) => String(translate(key) || '').toLocaleLowerCase().includes(normalized));
}

export function filterSettingsRows(rows, query, translate) {
  const normalized = String(query || '').trim().toLocaleLowerCase();
  if(!normalized) {
    return rows;
  }
  return rows.filter((row) => {
    const keys = row.titleRight ? [row.label, row.titleRight] : [row.label];
    return matchesSettingsQuery(keys, normalized, translate);
  });
}

export function getActiveSessionsCount(authorizationCount, connectedBot) {
  return authorizationCount + (connectedBot ? 1 : 0);
}

export function shouldShowTonStars(hasTransactions, balance) {
  return hasTransactions || (balance !== undefined && String(balance) !== '0');
}
