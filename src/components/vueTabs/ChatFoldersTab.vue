<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {getIconContent} from '@components/icon';
import rootScope from '@lib/rootScope';
import type {MyDialogFilter} from '@lib/storages/filters';
import type {LangPackKey} from '@lib/langPack';
import FolderTitle from '@/vue/folders/FolderTitle.vue';
import {
  createChatFoldersController,
  type ChatFolderItem,
  type ChatFoldersController,
  type ChatFoldersNavigation,
  type ChatFoldersPayload,
  type ChatFoldersSettings,
  type ChatFoldersSnapshot,
  type ChatFoldersTabBridge,
  type SuggestedFolderItem
} from '@components/vueTabs/chatFoldersModel';
import {mountLegacyAnimation} from '@components/vueTabs/legacyAnimation';
import {createAdapterLifecycle, createI18nAdapter, subscribeToRootScopeEvent} from '@/vue/adapters';

const props = defineProps<{
  tab: ChatFoldersTabBridge,
  payload: ChatFoldersPayload,
  navigation: ChatFoldersNavigation,
  settings: ChatFoldersSettings
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const isPremium = ref(rootScope.getPremium());
const visibleFolders = shallowRef<ChatFolderItem[]>([]);
const snapshot = shallowRef<ChatFoldersSnapshot>({
  folders: [],
  suggested: [],
  isReady: false,
  isAdding: false,
  tabsInSidebar: props.settings.tabsInSidebar,
  canCreateFolder: true
});
const draggedFilterId = ref<number>();
const stickerContainer = ref<HTMLDivElement>();
let animationCleanup: (() => void) | undefined;
let controller: ChatFoldersController;

function t(key: LangPackKey, args?: Parameters<typeof i18nAdapter.t>[1]) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function folderTitle(item: ChatFolderItem | SuggestedFolderItem) {
  return item.filter.title;
}

function summaryText(summary: {key: LangPackKey, args?: Parameters<typeof i18nAdapter.t>[1]}) {
  return t(summary.key, summary.args);
}

function getVisibleFolders(folders: readonly {filter: {id: number}}[], premium: boolean) {
  return folders.filter((item) => premium || item.filter.id !== 0) as ChatFolderItem[];
}

async function showFoldersLimit() {
  const {default: showLimitPopup} = await import('@components/popups/limit');
  showLimitPopup('folders');
}

function startDrag(filterId: number) {
  draggedFilterId.value = filterId;
}

async function dropFolder(filterId: number) {
  const draggedId = draggedFilterId.value;
  draggedFilterId.value = undefined;
  if(draggedId === undefined || draggedId === filterId) return;

  const ids = visibleFolders.value.map((item) => item.filter.id);
  const from = ids.indexOf(draggedId);
  const to = ids.indexOf(filterId);
  if(from === -1 || to === -1) return;
  ids.splice(from, 1);
  ids.splice(to, 0, draggedId);
  await controller.updateOrder(ids);
}

async function openNewFolder() {
  if(!(await controller.canCreate())) {
    void showFoldersLimit();
    return;
  }
  await props.navigation.openEditFolder();
}

async function addSuggested(item: SuggestedFolderItem) {
  if(!(await controller.addSuggested(item.filter.id))) void showFoldersLimit();
}

function openFolder(filter: MyDialogFilter) {
  if(filter.id === 0) return;
  void props.navigation.openEditFolder(filter);
}

async function updateTabsInSidebar(value: boolean) {
  controller.setTabsInSidebar(value);
  await props.settings.setTabsInSidebar(value);
}

async function loadAnimation() {
  if(!stickerContainer.value) return;

  try {
    animationCleanup = await mountLegacyAnimation({
      animationData: props.payload.animationData,
      container: stickerContainer.value,
      isDisposed: () => lifecycle.disposed,
      loop: false,
      autoplay: false,
      width: 86,
      height: 86
    });
  } catch(error) {
    if(!lifecycle.disposed) console.error('chat folders animation error', error);
  }
}

onMounted(() => {
  props.tab.container.classList.add('chat-folders-container');
  props.tab.scrollable.container.classList.add('chat-folders');

  controller = createChatFoldersController({
    payload: props.payload,
    managers: props.tab.managers,
    tabsInSidebar: props.settings.tabsInSidebar
  });
  snapshot.value = controller.getSnapshot();
  lifecycle.onDispose(controller.subscribe((nextSnapshot) => {
    snapshot.value = nextSnapshot;
    visibleFolders.value = getVisibleFolders(nextSnapshot.folders as unknown as readonly {filter: {id: number}}[], isPremium.value);
  }));

  i18nAdapter.subscribe(() => {
    languageVersion.value++;
  }, lifecycle);
  subscribeToRootScopeEvent('premium_toggle', (value) => {
    isPremium.value = value;
    visibleFolders.value = getVisibleFolders(snapshot.value.folders as unknown as readonly {filter: {id: number}}[], value);
  }, lifecycle);
  subscribeToRootScopeEvent('filter_update', (filter) => {
    void controller.updateFilter(filter);
  }, lifecycle);
  subscribeToRootScopeEvent('filter_delete', (filter) => {
    controller.deleteFilter(filter.id);
  }, lifecycle);
  subscribeToRootScopeEvent('filter_order', (order) => {
    void controller.updateOrder(order);
  }, lifecycle);
  void loadAnimation();
  void controller.load().catch((error) => console.error('chat folders initialization error', error));
});

onBeforeUnmount(() => {
  props.tab.container.classList.remove('chat-folders-container');
  props.tab.scrollable.container.classList.remove('chat-folders');
  animationCleanup?.();
  lifecycle.dispose();
  controller?.dispose();
});

</script>

<template lang="pug">
div.chat-folders-tab(data-testid="chat-folders-tab" :data-ready="snapshot.isReady")
  .sticker-container(ref="stickerContainer" data-testid="chat-folders-animation")
  .caption {{ t('ChatList.Filter.Header') }}
  button.btn-primary.btn-color-primary.btn-control(
    type="button"
    data-testid="chat-folders-create"
    :disabled="!snapshot.canCreateFolder || snapshot.isAdding"
    @click="openNewFolder"
  )
    span.tgico.tgico-add {{ getIconContent('add') }}
    span {{ t('ChatList.Filter.NewTitle') }}

  section.sidebar-left-section-container(
    data-testid="chat-folders-list"
    :class="{'hide': !visibleFolders.length}"
  )
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Filters') }}
          .folder-categories
            .folder-category-row(
              v-for="item in visibleFolders"
              :key="item.filter.id"
              draggable="true"
              :data-filter-id="item.filter.id"
              :data-testid="'chat-folder-' + item.filter.id"
              @dragstart="startDrag(item.filter.id)"
              @dragover.prevent
              @drop="dropFolder(item.filter.id)"
            )
              button.folder-category-button.btn.btn-primary.btn-transparent(
                type="button"
                :class="{'primary': item.filter.id === 0}"
                @click="openFolder(item.filter)"
              )
                FolderTitle(:title="folderTitle(item)" :middleware="props.tab.middleware")
                span.folder-category-summary(v-if="item.summary.length")
                  template(v-for="(summary, index) in item.summary" :key="summary.key")
                    span(v-if="index") ,&nbsp;
                    span {{ summaryText(summary) }}

  section.sidebar-left-section-container(
    data-testid="chat-folders-suggested"
    :class="{'hide': !snapshot.suggested.length}"
  )
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('FilterRecommended') }}
          .folder-categories
            .folder-category-row(
              v-for="item in snapshot.suggested"
              :key="item.filter.id"
              :data-testid="'chat-folder-suggested-' + item.filter.id"
            )
              .folder-category-button.btn.btn-primary.btn-transparent
                FolderTitle(:title="folderTitle(item)" :middleware="props.tab.middleware")
                span.folder-category-summary(v-if="item.summary.length")
                  template(v-for="(summary, index) in item.summary" :key="summary.key")
                    span(v-if="index") ,&nbsp;
                    span {{ summaryText(summary) }}
                button.btn-icon.blue(
                  type="button"
                  data-testid="chat-folder-add-suggested"
                  :disabled="item.isAdding || snapshot.isAdding"
                  :aria-label="t('Add')"
                  @click="addSuggested(item)"
                )
                  span.tgico.tgico-add {{ getIconContent('add') }}

  section.sidebar-left-section-container(data-testid="chat-folders-view")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('FiltersView') }}
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('FiltersOnLeft') }}
              input(type="radio" name="folders-view" :checked="snapshot.tabsInSidebar" @change="updateTabsInSidebar(true)")
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('FiltersOnTop') }}
              input(type="radio" name="folders-view" :checked="!snapshot.tabsInSidebar" @change="updateTabsInSidebar(false)")
</template>
