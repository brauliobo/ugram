<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import SidebarSuggestionBanner from '@/vue/sidebar/SidebarSuggestionBanner.vue';
import showFrozenPopup from '@components/popups/frozen';
import {foldersSidebarSource as defaultFoldersSidebarSource} from '@stores/foldersSidebar';

const props = defineProps({
  collapsed: {type: Boolean, default: undefined},
  foldersSidebarSource: {type: Object, default: undefined},
  onActivate: {type: Function, default: undefined}
});

const EMOJI = '🚫';
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const sidebarSource = props.foldersSidebarSource || defaultFoldersSidebarSource;
const sidebarCollapsed = ref(!!sidebarSource.getSnapshot().isSidebarCollapsed);

const isCollapsed = computed(() => props.collapsed ?? sidebarCollapsed.value);
const title = computed(() => {
  languageVersion.value;
  return i18n.t('Suggestion.Frozen.Title', [EMOJI]);
});
const subtitle = computed(() => {
  languageVersion.value;
  return i18n.t('Suggestion.Frozen.Subtitle');
});

function activate() {
  if(props.onActivate) {
    props.onActivate();
    return;
  }
  showFrozenPopup();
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
  :closable="false"
  :collapsed="isCollapsed"
  :emoji="EMOJI"
  :subtitle="subtitle"
  :title="title"
  collapsed-test-id="frozen-suggestion-collapsed"
  test-id="frozen-suggestion"
  @activate="activate"
)
</template>
