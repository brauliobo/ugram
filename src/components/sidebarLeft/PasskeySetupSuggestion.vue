<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import SidebarSuggestionBanner from '@/vue/sidebar/SidebarSuggestionBanner.vue';
import showPasskeyPopup from '@components/popups/passkey';
import rootScope from '@lib/rootScope';
import {foldersSidebarSource as defaultFoldersSidebarSource} from '@stores/foldersSidebar';

const props = defineProps({
  collapsed: {type: Boolean, default: undefined},
  foldersSidebarSource: {type: Object, default: undefined},
  managers: {type: Object, default: undefined},
  onOpenPasskey: {type: Function, default: undefined}
});

const EMOJI = '🔑';
const PASSKEY_SETUP_KEY = 'SETUP_PASSKEY';
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const sidebarSource = props.foldersSidebarSource || defaultFoldersSidebarSource;
const sidebarCollapsed = ref(!!sidebarSource.getSnapshot().isSidebarCollapsed);

const isCollapsed = computed(() => props.collapsed ?? sidebarCollapsed.value);
const title = computed(() => {
  languageVersion.value;
  return i18n.t('Suggestion.PasskeySetup', [EMOJI]);
});
const subtitle = computed(() => {
  languageVersion.value;
  return i18n.t('Suggestion.PasskeySetup.Subtitle');
});
const closeLabel = computed(() => {
  languageVersion.value;
  return i18n.t('Close');
});

function onDismissed() {
  const managers = props.managers || rootScope.managers;
  void managers.appPromoManager.dismissSuggestion(PASSKEY_SETUP_KEY);
}

function onClick() {
  const openPasskey = props.onOpenPasskey || showPasskeyPopup;
  openPasskey(onDismissed);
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
  collapsed-test-id="passkey-setup-suggestion-collapsed"
  test-id="passkey-setup-suggestion"
  @activate="onClick"
  @close="onDismissed"
)
</template>
