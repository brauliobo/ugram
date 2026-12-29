<script setup>
import {onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import rootScope from '@lib/rootScope';
import {REAL_FOLDERS} from '@appManagers/constants';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import PeerSelector from '@components/vueTabs/PeerSelector.vue';
import {createIncludedChatsController, getIncludedChatsCategories} from '@components/vueTabs/includedChatsModel';

const props = defineProps({
  filter: {type: Object, required: true},
  getAppConfig: {type: Function, required: true},
  onSetFilter: {type: Function, required: true},
  selectorControllerFactory: {type: Function, required: false},
  tab: {type: Object, required: true},
  type: {type: String, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const snapshot = shallowRef({selected: [], peerIds: [], categoryKeys: []});
const isReady = ref(false);
const isSaving = ref(false);
const languageVersion = ref(0);
const selectionLimit = ref(Number.MAX_SAFE_INTEGER);
const folderSubtitles = shallowRef(new Map());
const selector = shallowRef();
const categories = getIncludedChatsCategories(props.type);
const controller = shallowRef();

async function showFolderLimit() {
  const {default: showLimitPopup} = await import('@components/popups/limit');
  return showLimitPopup('folderPeers');
}

function t(key) {
  languageVersion.value;
  return i18n.t(key);
}

function isSelected(key) {
  return snapshot.value.selected.includes(key);
}

function onSelectionChange(values) {
  const peerIds = values.filter((value) => typeof value !== 'string');
  controller.value.setPeerSelection(peerIds);
}

function subtitle(row) {
  return folderSubtitles.value.get(row.peerId)?.join(', ') || '';
}

async function loadFolderSubtitles() {
  const result = new Map();
  const filters = await props.tab.managers.filtersStorage.getDialogFilters();
  await Promise.all(filters.filter((filter) => !REAL_FOLDERS.has(filter.id)).map(async(filter) => {
    const dialogs = await props.tab.managers.dialogsStorage.getFolderDialogs(filter.id);
    const title = filter.title?.text || String(filter.title || '');
    dialogs.forEach((dialog) => {
      const titles = result.get(dialog.peerId) || [];
      titles.push(title);
      result.set(dialog.peerId, titles);
    });
  }));
  folderSubtitles.value = result;
}

async function save() {
  if(isSaving.value) return;
  isSaving.value = true;
  try {
    await controller.value.save();
    props.tab.close();
  } catch(error) {
    console.error('included chats save error', error);
  } finally {
    isSaving.value = false;
  }
}

async function initialize() {
  controller.value = createIncludedChatsController({
    filter: props.filter,
    getInputPeerById: (peerId) => props.tab.managers.appPeersManager.getInputPeerById(peerId),
    onLimitReached: showFolderLimit,
    onSetFilter: props.onSetFilter,
    type: props.type
  });
  lifecycle.onDispose(() => controller.value.dispose());
  lifecycle.onDispose(controller.value.subscribe((nextSnapshot) => snapshot.value = nextSnapshot));
  const [, appConfig] = await Promise.all([loadFolderSubtitles(), props.getAppConfig()]);
  if(lifecycle.disposed) return;
  selectionLimit.value = rootScope.premium ? appConfig.dialog_filters_chats_limit_premium : appConfig.dialog_filters_chats_limit_default;
  controller.value.setLimit(selectionLimit.value);
  const onAppConfig = (nextConfig) => {
    selectionLimit.value = rootScope.premium ? nextConfig.dialog_filters_chats_limit_premium : nextConfig.dialog_filters_chats_limit_default;
    controller.value.setLimit(selectionLimit.value);
  };
  rootScope.addEventListener('app_config', onAppConfig);
  lifecycle.onDispose(() => rootScope.removeEventListener('app_config', onAppConfig));
  isReady.value = true;
}

i18n.subscribe(() => languageVersion.value++, lifecycle);
onMounted(() => {
  props.tab.container.classList.add('included-chatlist-container');
  void initialize().catch((error) => console.error('included chats initialization error', error));
});
onBeforeUnmount(() => {
  props.tab.container.classList.remove('included-chatlist-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
.included-chats-tab(data-testid="included-chats-tab" :data-mode="type" :data-ready="isReady")
  Teleport(:to="tab.header")
    button.btn-icon.btn-confirm.blue(
      v-if="type === 'excluded' || snapshot.selected.length"
      type="button"
      data-testid="included-chats-confirm"
      :disabled="isSaving"
      :aria-label="t('Save')"
      @click="save"
    )
      span.tgico.tgico-check {{ getIconContent('check') }}
  .included-chats-categories(data-testid="included-chats-categories")
    button.included-chats-category(
      v-for="category in categories"
      :key="category.key"
      type="button"
      role="checkbox"
      :aria-checked="isSelected(category.key)"
      :data-testid="`included-category-${category.key}`"
      @click="controller.toggle(category.key)"
    )
      span.tgico(:class="`tgico-${isSelected(category.key) && category.icoFilled ? category.icoFilled : category.ico}`")
      span {{ t(category.text) }}
      span.included-category-check(aria-hidden="true")
        span.tgico.tgico-check(v-if="isSelected(category.key)") {{ getIconContent('check') }}
  PeerSelector(
    v-if="controller"
    ref="selector"
    checkbox-side="right"
    :controller-factory="selectorControllerFactory"
    :middleware="tab.middleware"
    :options="{contactsDialogFallback: true, initialSelected: snapshot.peerIds, limit: selectionLimit, managers: tab.managers, peerTypes: ['dialogs', 'contacts']}"
    :subtitle="subtitle"
    @change="onSelectionChange"
    @limit="showFolderLimit"
  )
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
:global(.included-chats-container > .sidebar-content > .scrollable),
:global(.included-chats-container > .sidebar-content > .scrollable > .vue-tab-host) {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.included-chats-tab {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.included-chats-categories {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  padding: var(--ds-space-2);
}

.included-chats-category {
  align-items: center;
  background: transparent;
  border: 0;
  border-radius: var(--ds-radius-md);
  color: var(--primary-text-color);
  display: flex;
  gap: var(--ds-space-2-5);
  min-height: var(--ds-space-11-5);
  padding-inline: var(--ds-space-3);
  text-align: start;
}

.included-chats-category:hover,
.included-chats-category:focus-visible {
  background: var(--ds-hover-surface);
}

.included-category-check {
  margin-inline-start: auto;
}

@media (max-width: bp.$compact-max) {
  .included-chats-categories {
    grid-template-columns: 1fr;
  }

  .included-chats-tab {
    min-height: calc(100vh - var(--ds-space-14));
  }
}
</style>
