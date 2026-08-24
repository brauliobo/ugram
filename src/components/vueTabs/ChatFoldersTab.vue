<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { getIconContent } from '@components/icon';
import rootScope from '@lib/rootScope';
import FolderTitle from '@/vue/folders/FolderTitle.vue';
import { createChatFoldersController } from '@components/vueTabs/chatFoldersModel';
import { mountLegacyAnimation } from '@components/vueTabs/legacyAnimation';
import { createAdapterLifecycle, createI18nAdapter, subscribeToRootScopeEvent } from '@/vue/adapters';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    navigation: { type: Object, required: true },
    settings: { type: Object, required: true }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const isPremium = ref(rootScope.getPremium());
const visibleFolders = shallowRef([]);
const snapshot = shallowRef({
    folders: [],
    suggested: [],
    isReady: false,
    isAdding: false,
    tabsInSidebar: props.settings.tabsInSidebar,
    canCreateFolder: true
});
const draggedFilterId = ref();
const stickerContainer = ref();
let animationCleanup;
let controller;
function t(key, args) {
    languageVersion.value;
    return i18nAdapter.t(key, args);
}
function folderTitle(item) {
    return item.filter.title;
}
function summaryText(summary) {
    return t(summary.key, summary.args);
}
function getVisibleFolders(folders, premium) {
    return folders.filter((item) => premium || item.filter.id !== 0);
}
function showFoldersLimit() {
    return __awaiter(this, void 0, void 0, function* () {
        const { default: showLimitPopup } = yield import('@components/popups/limit');
        showLimitPopup('folders');
    });
}
function startDrag(filterId) {
    draggedFilterId.value = filterId;
}
function dropFolder(filterId) {
    return __awaiter(this, void 0, void 0, function* () {
        const draggedId = draggedFilterId.value;
        draggedFilterId.value = undefined;
        if (draggedId === undefined || draggedId === filterId)
            return;
        const ids = visibleFolders.value.map((item) => item.filter.id);
        const from = ids.indexOf(draggedId);
        const to = ids.indexOf(filterId);
        if (from === -1 || to === -1)
            return;
        ids.splice(from, 1);
        ids.splice(to, 0, draggedId);
        yield controller.updateOrder(ids);
    });
}
function openNewFolder() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!(yield controller.canCreate())) {
            void showFoldersLimit();
            return;
        }
        yield props.navigation.openEditFolder();
    });
}
function addSuggested(item) {
    return __awaiter(this, void 0, void 0, function* () {
        if (!(yield controller.addSuggested(item.filter.id)))
            void showFoldersLimit();
    });
}
function openFolder(filter) {
    if (filter.id === 0)
        return;
    void props.navigation.openEditFolder(filter);
}
function updateTabsInSidebar(value) {
    return __awaiter(this, void 0, void 0, function* () {
        controller.setTabsInSidebar(value);
        yield props.settings.setTabsInSidebar(value);
    });
}
function loadAnimation() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!stickerContainer.value)
            return;
        try {
            animationCleanup = yield mountLegacyAnimation({
                animationData: props.payload.animationData,
                container: stickerContainer.value,
                isDisposed: () => lifecycle.disposed,
                loop: false,
                autoplay: false,
                width: 86,
                height: 86
            });
        }
        catch (error) {
            if (!lifecycle.disposed)
                console.error('chat folders animation error', error);
        }
    });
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
        visibleFolders.value = getVisibleFolders(nextSnapshot.folders, isPremium.value);
    }));
    i18nAdapter.subscribe(() => {
        languageVersion.value++;
    }, lifecycle);
    subscribeToRootScopeEvent('premium_toggle', (value) => {
        isPremium.value = value;
        visibleFolders.value = getVisibleFolders(snapshot.value.folders, value);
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
    animationCleanup === null || animationCleanup === void 0 ? void 0 : animationCleanup();
    lifecycle.dispose();
    controller === null || controller === void 0 ? void 0 : controller.dispose();
});</script>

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
