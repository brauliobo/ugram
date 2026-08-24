import type {Authorization, ConnectedBot} from '@layer';
import type {LangPackKey} from '@lib/langPack';
import type {SliderSuperTab} from '@components/slider';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';

export type SettingsNavigationTarget =
  | 'notifications'
  | 'data'
  | 'privacy'
  | 'general'
  | 'ugram'
  | 'powerSaving'
  | 'archive'
  | 'quickReaction'
  | 'folders'
  | 'stickers'
  | 'speakers'
  | 'language'
  | 'keyboard';

export type SettingsNavigationRow = {
  id: SettingsNavigationTarget,
  icon: Icon,
  label: LangPackKey,
  testId: string,
  titleRight?: LangPackKey
};

export type ActiveSessionsNavigationArgs = {
  authorizations: Authorization.authorization[],
  connectedBot?: ConnectedBot.connectedBot,
  onClose: () => void
};

export type SettingsNavigationActions = Record<SettingsNavigationTarget, () => void> & {
  activeSessions: (args: ActiveSessionsNavigationArgs) => void,
  editProfile: () => void
};

export type SettingsOverviewTabBridge = VueTabBridge & Pick<SliderSuperTab, 'container' | 'scrollable' | 'listenerSetter'> & {
  open: SettingsNavigationActions
};

export const DESKTOP_BOTTOM_BAR_LABELS = ['Contacts', 'Calls', 'Chats', 'Settings'] as const;

export const SETTINGS_NAVIGATION_ROWS: readonly SettingsNavigationRow[] = [
  {id: 'notifications', icon: 'unmute', label: 'AccountSettings.Notifications', testId: 'settings-row-notifications'},
  {id: 'data', icon: 'data', label: 'DataSettings', testId: 'settings-row-data'},
  {id: 'privacy', icon: 'lock', label: 'AccountSettings.PrivacyAndSecurity', testId: 'settings-row-privacy'},
  {id: 'general', icon: 'settings', label: 'Telegram.GeneralSettingsViewController', testId: 'settings-row-general'},
  {id: 'ugram', icon: 'settings', label: 'Ugram.Settings.Title', testId: 'settings-row-ugram'},
  {id: 'powerSaving', icon: 'animations', label: 'LiteMode.Title', testId: 'settings-row-power-saving'},
  {id: 'archive', icon: 'archive', label: 'ArchiveSettings', testId: 'settings-row-archive'},
  {id: 'quickReaction', icon: 'stickers_face', label: 'DoubleTapSetting', testId: 'settings-row-quick-reaction'},
  {id: 'folders', icon: 'folder', label: 'AccountSettings.Filters', testId: 'settings-row-folders'},
  {id: 'stickers', icon: 'stickers_face', label: 'StickersName', testId: 'settings-row-stickers'},
  {id: 'speakers', icon: 'videocamera', label: 'AccountSettings.SpeakersAndCamera', testId: 'settings-row-speakers'},
  {id: 'language', icon: 'language', label: 'AccountSettings.Language', testId: 'settings-row-language', titleRight: 'LanguageName'},
  {id: 'keyboard', icon: 'keyboard', label: 'KeyboardShortcuts.Title', testId: 'settings-row-keyboard'}
];

export function getActiveSessionsCount(authorizationCount: number, connectedBot?: ConnectedBot.connectedBot) {
  return authorizationCount + (connectedBot ? 1 : 0);
}

export function shouldShowTonStars(hasTransactions: boolean, balance: string | number | undefined) {
  return hasTransactions || (balance !== undefined && String(balance) !== '0');
}
