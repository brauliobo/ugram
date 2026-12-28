<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import SidebarSuggestionBanner from '@/vue/sidebar/SidebarSuggestionBanner.vue';
import {toastNew} from '@components/toast';
import IS_NOTIFICATION_SUPPORTED from '@environment/notificationSupport';
import uiNotificationsManager from '@lib/uiNotificationsManager';
import {setAppSettings as defaultSetAppSettings} from '@stores/appSettings';
import {foldersSidebarSource as defaultFoldersSidebarSource} from '@stores/foldersSidebar';

const props = defineProps({
  collapsed: {type: Boolean, default: undefined},
  foldersSidebarSource: {type: Object, default: undefined},
  notificationSupported: {type: Boolean, default: undefined},
  onDismiss: {type: Function, default: undefined},
  onEnable: {type: Function, default: undefined},
  setAppSettings: {type: Function, default: undefined}
});

const EMOJI = '🔔';
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const sidebarSource = props.foldersSidebarSource || defaultFoldersSidebarSource;
const sidebarCollapsed = ref(!!sidebarSource.getSnapshot().isSidebarCollapsed);

const isCollapsed = computed(() => props.collapsed ?? sidebarCollapsed.value);
const title = computed(() => {
  languageVersion.value;
  return i18n.t('Suggestion.Notifications', [EMOJI]);
});
const subtitle = computed(() => {
  languageVersion.value;
  return i18n.t('Suggestion.Notifications.Subtitle');
});
const closeLabel = computed(() => {
  languageVersion.value;
  return i18n.t('Close');
});

function onDismissed() {
  const updateSettings = props.setAppSettings || defaultSetAppSettings;
  void updateSettings('notifications', 'suggested', true);
  if(props.onDismiss) {
    props.onDismiss();
    return;
  }
  toastNew({langPackKey: 'Suggestion.Notifications.Dismissed'});
}

function onClick() {
  const supported = props.notificationSupported ?? IS_NOTIFICATION_SUPPORTED;
  if(!supported || typeof Notification === 'undefined') {
    onDismissed();
    return;
  }
  const updateSettings = props.setAppSettings || defaultSetAppSettings;
  Notification.requestPermission().then((permission) => {
    if(permission === 'granted') {
      void updateSettings('notifications', 'suggested', true);
      if(props.onEnable) {
        props.onEnable();
        return;
      }
      void uiNotificationsManager.onPushConditionsChange();
    }
    else if(permission === 'denied') {
      throw 1;
    }
  }).catch(onDismissed);
}

i18n.subscribe(() => languageVersion.value++, lifecycle);
const unsubscribeSidebar = sidebarSource.subscribe((next) => {
  sidebarCollapsed.value = !!next.isSidebarCollapsed;
});
onBeforeUnmount(() => {
  unsubscribeSidebar();
  lifecycle.dispose();
});
</script>

<template lang="pug">
SidebarSuggestionBanner(
  :closable="true"
  :close-label="closeLabel"
  :collapsed="isCollapsed"
  :emoji="EMOJI"
  :subtitle="subtitle"
  :title="title"
  collapsed-test-id="notifications-suggestion-collapsed"
  test-id="notifications-suggestion"
  @activate="onClick"
  @close="onDismissed"
)
</template>
