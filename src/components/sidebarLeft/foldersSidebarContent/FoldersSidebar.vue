<script setup>var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import {getIconContent} from '@components/icon';
import ripple from '@components/ripple';
import {REAL_FOLDERS} from '@appManagers/constants';
import I18n from '@lib/langPack';
import FolderItem from '@components/sidebarLeft/foldersSidebarContent/FolderItem.vue';
import Sortable from '@helpers/dom/sortable';
import {getMiddleware} from '@helpers/middleware';
import {createFolderReorderController} from '@components/folderReorderController';
import useFoldersSidebar from '@/vue/composables/useFoldersSidebar';
import useFolders from '@/vue/composables/useFolders';
const props = defineProps({
    foldersAdapter: {type: Object, required: false},
    state: {type: Object, required: true}
});
const {foldersSidebarShown} = useFoldersSidebar();
const {folderItems, isPremium, selectedFolderId} = useFolders(props.foldersAdapter);
const emit = defineEmits(['folder-click', 'folder-order-preview', 'folder-order-commit', 'add-folders', 'open-folders', 'mounted', 'unmounted']);
const backgroundCanvas = ref();
const scrollable = ref();
const addFoldersButton = ref();
const canShowAddFolders = ref(false);
const addFoldersOffset = ref(0);
const scrolledStart = ref(true);
const scrolledEnd = ref(true);
const orderedItems = shallowRef(folderItems.value);
const announcement = ref('');
const activeReorderId = ref();
const equalizerIcon = 'equalizer';
const plusIcon = getIconContent('plus');
const foldersName = I18n.format('Filters', true);
const addFoldersName = I18n.format('ChatList.Filter.Include.AddChat', true);
let mounted = false;
let addFoldersRippleDispose;
let sortableMiddleware;
let reorderController;
const scrollableClass = computed(() => ({
    'scrollable-y-bordered': true,
    'scrolled-start': scrolledStart.value,
    'scrolled-end': scrolledEnd.value
}));
const addFoldersStyle = computed(() => ({
    '--offset': String(addFoldersOffset.value)
}));
function updateScrollEdges() {
    if(!scrollable.value)
        return;
    scrolledStart.value = scrollable.value.scrollTop <= 0;
    scrolledEnd.value = scrollable.value.scrollTop + scrollable.value.clientHeight >= scrollable.value.scrollHeight - 1;
}
function updateCanShowAddFolders() {
    if(!scrollable.value)
        return;
    const selectedId = selectedFolderId.value;
    const selectedItem = folderItems.value.find(({id}) => id === selectedId);
    if(!selectedItem || !selectedId || REAL_FOLDERS.has(selectedId) || selectedItem.chatsCount !== 0) {
        canShowAddFolders.value = false;
        return;
    }
    const selectedElement = scrollable.value.querySelector(`[data-filter-id="${selectedId}"]`);
    if(!selectedElement) {
        canShowAddFolders.value = false;
        return;
    }
    const containerRect = scrollable.value.getBoundingClientRect();
    const itemRect = selectedElement.getBoundingClientRect();
    const offset = itemRect.top + itemRect.height / 2 - containerRect.top;
    const margin = 50;
    addFoldersOffset.value = offset;
    canShowAddFolders.value = offset > margin && offset < containerRect.height - margin;
}
function updateScrollableState() {
    updateScrollEdges();
    updateCanShowAddFolders();
}
function handleAddFoldersKeydown(event) {
    if(event.key !== 'Enter' && event.key !== ' ')
        return;
    event.preventDefault();
    emit('add-folders', selectedFolderId.value);
}
function getOrder() {
    return orderedItems.value.map(({id}) => id);
}
function applyOrder(order) {
    const byId = new Map(orderedItems.value.map((item) => [item.id, item]));
    orderedItems.value = order.map((id) => byId.get(id)).filter(Boolean);
    emit('folder-order-preview', order);
}
function focusHandle(id) {
    const handle = scrollable.value === null || scrollable.value === void 0 ? void 0 : scrollable.value.querySelector(`[data-filter-id="${id}"] .folder-reorder-handle`);
    handle === null || handle === void 0 ? void 0 : handle.focus();
}
function createReorderController() {
    reorderController = createFolderReorderController({
        getOrder,
        getLockedIds: () => isPremium.value ? [] : [0],
        isLocked: (id) => !isPremium.value && id === 0,
        getName: (id) => {
            const item = orderedItems.value.find((current) => current.id === id);
            return (item === null || item === void 0 ? void 0 : item.name) || (item === null || item === void 0 ? void 0 : item.title.text) || '';
        },
        applyOrder,
        commitOrder: (order) => emit('folder-order-commit', order),
        announce: (message) => announcement.value = message,
        focus: focusHandle,
        setActive: (id) => activeReorderId.value = id
    });
}
function setupSortable() {
    sortableMiddleware === null || sortableMiddleware === void 0 ? void 0 : sortableMiddleware.destroy();
    sortableMiddleware = undefined;
    if(!foldersSidebarShown.value || !scrollable.value)
        return;
    sortableMiddleware = getMiddleware();
    const element = scrollable.value;
    const scrollableAdapter = {
        container: element,
        scrollPositionProperty: 'scrollTop',
        get scrollPosition() { return element.scrollTop; },
        set scrollPosition(value) { element.scrollTop = value; }
    };
    new Sortable({
        list: element,
        middleware: sortableMiddleware.get(),
        scrollable: scrollableAdapter,
        handleSelector: '.folder-reorder-handle',
        keyAttribute: 'filterId',
        onOrder: (order) => emit('folder-order-commit', order)
    });
}
function syncMountState() {
    return __awaiter(this, void 0, void 0, function* () {
        yield nextTick();
        const shouldMount = foldersSidebarShown.value && !!backgroundCanvas.value && !!scrollable.value;
        if(shouldMount && !mounted) {
            mounted = true;
            emit('mounted', {
                backgroundCanvas: backgroundCanvas.value,
                scrollable: scrollable.value
            });
        }
        else if(!shouldMount && mounted) {
            mounted = false;
            emit('unmounted');
        }
    });
}
watch(foldersSidebarShown, () => __awaiter(void 0, void 0, void 0, function* () {
    yield syncMountState();
    yield nextTick();
    setupSortable();
}), {immediate: true});
watch(folderItems, (items) => {
    if(activeReorderId.value === undefined)
        orderedItems.value = items;
}, {deep: true});
watch(() => [selectedFolderId.value, folderItems.value], () => __awaiter(void 0, void 0, void 0, function* () {
    yield nextTick();
    updateScrollableState();
}), {deep: true});
watch(canShowAddFolders, (visible) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    yield nextTick();
    addFoldersRippleDispose === null || addFoldersRippleDispose === void 0 ? void 0 : addFoldersRippleDispose();
    addFoldersRippleDispose = undefined;
    if(visible && addFoldersButton.value) {
        addFoldersRippleDispose = (_a = ripple(addFoldersButton.value)) === null || _a === void 0 ? void 0 : _a.dispose;
    }
}));
onMounted(() => {
    createReorderController();
    updateScrollableState();
    void syncMountState();
});
onBeforeUnmount(() => {
    sortableMiddleware === null || sortableMiddleware === void 0 ? void 0 : sortableMiddleware.destroy();
    addFoldersRippleDispose === null || addFoldersRippleDispose === void 0 ? void 0 : addFoldersRippleDispose();
    if(mounted)
        emit('unmounted');
});
</script>

<template lang="pug">
template(v-if="foldersSidebarShown")
  .folders-sidebar__background(aria-hidden="true")
    canvas.folders-sidebar__background-gradient(ref="backgroundCanvas")

  .folders-sidebar__scrollable-position
    div.folders-sidebar__scrollable.scrollable.scrollable-y.no-scrollbar(
      ref="scrollable"
      data-testid="folders-sidebar-list"
      :class="scrollableClass"
      @scroll.passive="updateScrollableState"
    )
      FolderItem(
        v-for="item in orderedItems"
        :key="item.id"
        :item="item"
        :selected-folder-id="selectedFolderId"
        :can-reorder="isPremium || item.id !== 0"
        :reorder-locked="!isPremium && item.id === 0"
        :reorder-active="activeReorderId === item.id"
        @click="emit('folder-click', item.id)"
        @reorder-keydown="reorderController.handleKeydown($event, item.id)"
      )

    .folder-reorder-announcement.sr-only(aria-live="polite") {{ announcement }}

    .folders-sidebar__add-folders-button(
      v-if="canShowAddFolders"
      ref="addFoldersButton"
      :style="addFoldersStyle"
      :aria-label="addFoldersName"
      :title="addFoldersName"
      role="button"
      tabindex="0"
      @click="emit('add-folders', selectedFolderId)"
      @keydown="handleAddFoldersKeydown"
    )
      span.folders-sidebar__add-folders-button-icon.tgico {{ plusIcon }}
      .folders-sidebar__add-folders-button-name {{ addFoldersName }}

  FolderItem.folders-sidebar__menu-button.is-last(
    :icon="equalizerIcon"
    :aria-label="foldersName"
    :title="foldersName"
    @click="emit('open-folders')"
  )
</template>
