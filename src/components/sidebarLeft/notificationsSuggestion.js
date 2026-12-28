import NotificationsSuggestion from '@components/sidebarLeft/NotificationsSuggestion.vue';
import {mountSidebarVaporComponent} from '@components/sidebarLeft/pendingSuggestion';
import IS_NOTIFICATION_SUPPORTED from '@environment/notificationSupport';
import {appSettingsSource as defaultAppSettingsSource} from '@stores/appSettings';

export default function createNotificationsSuggestion(options = {}) {
  const settingsSource = options.appSettingsSource || defaultAppSettingsSource;
  const supported = options.notificationSupported ?? IS_NOTIFICATION_SUPPORTED;
  return {
    available: () => supported &&
      !settingsSource.get().notifications?.suggested &&
      typeof Notification !== 'undefined' &&
      Notification.permission !== 'granted',
    component: () => mountSidebarVaporComponent(NotificationsSuggestion, {
      collapsed: options.collapsed,
      foldersSidebarSource: options.foldersSidebarSource,
      notificationSupported: supported,
      onDismiss: options.onDismiss,
      onEnable: options.onEnable,
      setAppSettings: options.setAppSettings
    })
  };
}
