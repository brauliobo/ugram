<script setup>import {nextTick, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import Switch from '@/vue/common/inputs/Switch.vue';
import {toastNew} from '@components/toast';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import {getIconForFilter} from '@components/sidebarLeft/foldersSidebarContent/utils';
import FolderTitle from '@/vue/folders/FolderTitle.vue';
import {createChatFoldersController} from '@components/vueTabs/chatFoldersModel';
import {mountLegacyAnimation} from '@components/vueTabs/legacyAnimation';
import {createAdapterLifecycle, createI18nAdapter, subscribeToRootScopeEvent} from '@/vue/adapters';
import Sortable from '@helpers/dom/sortable';
import {getMiddleware} from '@helpers/middleware';
import {createFolderReorderController} from '@components/folderReorderController';
import FolderReorderHandle from '@components/FolderReorderHandle.vue';
import backend, {BACKEND_EVENTS} from '@backend';
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: true},
    navigation: {type: Object, required: true},
    settings: {type: Object, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const isPremium = ref(backend.session.peekPremium());
const tagsEnabled = ref(false);
const changingTags = ref(false);
async function toggleTags(enabled) {
    changingTags.value = true;
    try {
        await backend.folders.setTagsEnabled(enabled);
    } catch{
        toastNew({langPackKey: 'Error.AnError'});
    } finally {
        changingTags.value = false;
    }
}
const visibleFolders = shallowRef([]);
const snapshot = shallowRef({
    folders: [],
    suggested: [],
    isReady: false,
    isAdding: false,
    tabsInSidebar: props.settings.tabsInSidebar,
    canCreateFolder: true
});
const folderList = ref();
const announcement = ref('');
const activeReorderId = ref();
const stickerContainer = ref();
let animationCleanup;
let controller;
let reorderController;
const sortableMiddleware = getMiddleware();
function t(key, args) {
    languageVersion.value;
    return i18nAdapter.t(key, args);
}
function folderTitle(item) {
    return item.filter.title;
}
function folderFallbackLabel(item) {
    if(item.filter.id === 0)
        return t('FilterAllChats');
    return item.filter.title?.text || t('Filter');
}
function hasCustomTitle(item) {
    return item.filter.id !== 0 && !!(item.filter.title?.text || item.filter.title?.entities?.length);
}
function folderIconName(filter) {
    return getIconForFilter(filter);
}
function summaryText(summary) {
    return t(summary.key, summary.args);
}
function getVisibleFolders(folders, premium) {
    return folders.filter((item) => premium || item.filter.id !== 0);
}
async function showFoldersLimit() {
    const {default: showLimitPopup} = await import('@components/popups/limit');
    showLimitPopup('folders');
}
function getVisibleOrder() {
    return visibleFolders.value.map((item) => item.filter.id);
}
function applyVisibleOrder(order) {
    controller.applyOrder(order);
}
function focusHandle(id) {
    const handle = folderList.value === null || folderList.value === void 0 ? void 0 : folderList.value.querySelector(`[data-filter-id="${id}"] .folder-reorder-handle`);
    handle === null || handle === void 0 ? void 0 : handle.focus();
}
function setupReordering() {
    reorderController = createFolderReorderController({
        getOrder: getVisibleOrder,
        getLockedIds: () => isPremium.value ? [] : [0],
        isLocked: (id) => !isPremium.value && id === 0,
        getName: (id) => {
            const item = visibleFolders.value.find(({filter}) => filter.id === id);
            return (item === null || item === void 0 ? void 0 : item.filter.title.text) || '';
        },
        applyOrder: applyVisibleOrder,
        commitOrder: (order) => controller.commitOrder(order),
        announce: (message) => announcement.value = message,
        focus: focusHandle,
        setActive: (id) => activeReorderId.value = id
    });
    if(!folderList.value)
        return;
    new Sortable({
        list: folderList.value,
        middleware: sortableMiddleware.get(),
        scrollable: props.tab.scrollable,
        handleSelector: '.folder-reorder-handle',
        keyAttribute: 'filterId',
        onOrder: (order) => void controller.commitOrder(order).catch(() => undefined)
    });
}
async function openNewFolder() {
    if(!(await controller.canCreate())) {
        void showFoldersLimit();
        return;
    }
    await props.navigation.openEditFolder();
}
async function addSuggested(item) {
    if(!(await controller.addSuggested(item.filter.id)))
        void showFoldersLimit();
}
function openFolder(filter) {
    if(filter.id === 0)
        return;
    void props.navigation.openEditFolder(filter);
}
async function updateTabsInSidebar(value) {
    controller.setTabsInSidebar(value);
    await props.settings.setTabsInSidebar(value);
}
async function loadAnimation() {
    if(!stickerContainer.value)
        return;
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
    }
    catch(error) {
        if(!lifecycle.disposed)
            console.error('chat folders animation error', error);
    }
}
onMounted(() => {
    if(backend.supports('dialogs.folderTags')) {
        subscribeToRootScopeEvent(BACKEND_EVENTS.FOLDER_TAGS, (value) => { tagsEnabled.value = value; }, lifecycle);
        void backend.folders.getTagsEnabled().then((value) => { tagsEnabled.value = value; });
    }
    props.tab.container.classList.add('chat-folders-container');
    props.tab.scrollable.container.classList.add('chat-folders');
    controller = createChatFoldersController({
        payload: props.payload,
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
    subscribeToRootScopeEvent(BACKEND_EVENTS.PREMIUM_TOGGLE, (value) => {
        isPremium.value = value;
        visibleFolders.value = getVisibleFolders(snapshot.value.folders, value);
    }, lifecycle);
    subscribeToRootScopeEvent(BACKEND_EVENTS.FILTER_UPDATE, (filter) => {
        void controller.updateFilter(filter);
    }, lifecycle);
    subscribeToRootScopeEvent(BACKEND_EVENTS.FILTER_NEW, (filter) => {
        void controller.updateFilter(filter);
    }, lifecycle);
    subscribeToRootScopeEvent(BACKEND_EVENTS.FILTER_DELETE, (filter) => {
        controller.deleteFilter(filter.id);
    }, lifecycle);
    subscribeToRootScopeEvent(BACKEND_EVENTS.FILTER_ORDER, (order) => {
        controller.applyOrder(order);
    }, lifecycle);
    void loadAnimation();
    void controller.load().then(() => nextTick()).then(setupReordering).catch((error) => console.error('chat folders initialization error', error));
});
onBeforeUnmount(() => {
    props.tab.container.classList.remove('chat-folders-container');
    props.tab.scrollable.container.classList.remove('chat-folders');
    animationCleanup === null || animationCleanup === void 0 ? void 0 : animationCleanup();
    lifecycle.dispose();
    sortableMiddleware.destroy();
    controller === null || controller === void 0 ? void 0 : controller.dispose();
});
</script>

<template lang="pug">
div.chat-folders-tab(data-testid="chat-folders-tab" :data-ready="snapshot.isReady")
  .sticker-container(ref="stickerContainer" data-testid="chat-folders-animation")
  .caption {{ t('ChatList.Filter.Header') }}
  Button.btn-primary.btn-color-primary.btn-control(
    variant="primary"
    icon="add"
    test-id="chat-folders-create"
    :disabled="!snapshot.canCreateFolder || snapshot.isAdding"
    @click="openNewFolder"
  ) {{ t('ChatList.Filter.NewTitle') }}

  section.sidebar-left-section-container(
    data-testid="chat-folders-list"
    :class="{'hide': !visibleFolders.length}"
  )
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Filters') }}
          .folder-categories(ref="folderList")
            .folder-category-row(
              v-for="item in visibleFolders"
              :key="item.filter.id"
              :data-filter-id="item.filter.id"
              :data-testid="'chat-folder-' + item.filter.id"
            )
              button.folder-category-button.hover-effect(
                type="button"
                :class="{'is-all-chats': item.filter.id === 0}"
                @click="openFolder(item.filter)"
              )
                span.folder-category-icon(aria-hidden="true")
                  span.folder-category-emoji(v-if="item.filter.emoticon") {{ item.filter.emoticon }}
                  Icon(v-else="" :name="folderIconName(item.filter)")
                span.folder-category-copy
                  span.folder-category-title
                    FolderTitle(v-if="hasCustomTitle(item)" :title="folderTitle(item)" :middleware="props.tab.middleware")
                    span(v-else="") {{ folderFallbackLabel(item) }}
                  span.folder-category-summary(v-if="item.summary.length")
                    template(v-for="(summary, index) in item.summary" :key="summary.key")
                      span(v-if="index") ,&nbsp;
                      span {{ summaryText(summary) }}
                  span.folder-category-summary(v-else-if="item.filter.id === 0") {{ t('FilterAllChatsSubtitle') }}
              FolderReorderHandle(
                :label="`Move ${folderFallbackLabel(item)}`"
                :locked="!isPremium && item.filter.id === 0"
                :active="activeReorderId === item.filter.id"
                @keydown="reorderController.handleKeydown($event, item.filter.id)"
              )
          .folder-reorder-announcement.sr-only(aria-live="polite") {{ announcement }}

  section.sidebar-left-section-container(
    data-testid="chat-folders-suggested"
    :class="{'hide': !snapshot.suggested.length}"
  )
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('FilterRecommended') }}
          .folder-categories
            .folder-category-row.folder-category-row--suggested(
              v-for="item in snapshot.suggested"
              :key="item.filter.id"
              :data-testid="'chat-folder-suggested-' + item.filter.id"
            )
              .folder-category-button
                span.folder-category-icon(aria-hidden="true")
                  span.folder-category-emoji(v-if="item.filter.emoticon") {{ item.filter.emoticon }}
                  Icon(v-else="" :name="folderIconName(item.filter)")
                span.folder-category-copy
                  span.folder-category-title
                    FolderTitle(v-if="hasCustomTitle(item)" :title="folderTitle(item)" :middleware="props.tab.middleware")
                    span(v-else="") {{ folderFallbackLabel(item) }}
                  span.folder-category-summary(v-if="item.summary.length")
                    template(v-for="(summary, index) in item.summary" :key="summary.key")
                      span(v-if="index") ,&nbsp;
                      span {{ summaryText(summary) }}
              Button.folder-category-add.btn-icon.blue(
                variant="ghost"
                icon="add"
                icon-only
                test-id="chat-folder-add-suggested"
                :disabled="item.isAdding || snapshot.isAdding"
                :aria-label="t('Add')"
                @click="addSuggested(item)"
              )

  section.sidebar-left-section-container(data-testid="chat-folders-view")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('FiltersView') }}
          Switch.folder-tag-toggle(
            v-if="isPremium && backend.supports('dialogs.folderTags')"
            :checked="tagsEnabled"
            :aria-label="t('FilterShowTags')"
            :disabled="changingTags"
            test-id="folder-tags"
            @change="toggleTags"
          )
            span {{ t('FilterShowTags') }}
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title
                label.radio-field
                  input(type="radio" name="folders-view" :checked="snapshot.tabsInSidebar" :aria-label="t('FiltersOnLeft')" @change="updateTabsInSidebar(true)")
                  .radio-field-main {{ t('FiltersOnLeft') }}
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title
                label.radio-field
                  input(type="radio" name="folders-view" :checked="!snapshot.tabsInSidebar" :aria-label="t('FiltersOnTop')" @change="updateTabsInSidebar(false)")
                  .radio-field-main {{ t('FiltersOnTop') }}
</template>
