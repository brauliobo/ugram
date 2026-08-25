<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import {getIconContent} from '@components/icon';
import {REAL_FOLDERS} from '@appManagers/constants';
import I18n from '@lib/langPack';
import FolderItem from '@components/sidebarLeft/foldersSidebarContent/FolderItem.vue';
import Sortable from '@helpers/dom/sortable';
import {getMiddleware} from '@helpers/middleware';
import {createFolderReorderController} from '@components/folderReorderController';
import useFoldersSidebar from '@/vue/composables/useFoldersSidebar';
import useFolders from '@/vue/composables/useFolders';

const props = defineProps({
  foldersAdapter: {type: Object, required: false}
});

const emit = defineEmits([
  'folder-click',
  'folder-order-preview',
  'folder-order-commit',
  'add-folders',
  'open-folders',
  'mounted',
  'unmounted'
]);
const {foldersSidebarShown} = useFoldersSidebar();
const {folderItems, isPremium, selectedFolderId} = useFolders(props.foldersAdapter);
const scrollable = ref();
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

function getOrder() {
  return orderedItems.value.map(({id}) => id);
}

function applyOrder(order) {
  const byId = new Map(orderedItems.value.map((item) => [item.id, item]));
  orderedItems.value = order.map((id) => byId.get(id)).filter(Boolean);
  emit('folder-order-preview', order);
}

function focusHandle(id) {
  scrollable.value?.querySelector(`[data-filter-id="${id}"] .folder-reorder-handle`)?.focus();
}

function createReorderController() {
  reorderController = createFolderReorderController({
    getOrder,
    getLockedIds: () => isPremium.value ? [] : [0],
    isLocked: (id) => !isPremium.value && id === 0,
    getName: (id) => {
      const item = orderedItems.value.find((current) => current.id === id);
      return item?.name || item?.title?.text || '';
    },
    applyOrder,
    commitOrder: (order) => emit('folder-order-commit', order),
    announce: (message) => announcement.value = message,
    focus: focusHandle,
    setActive: (id) => activeReorderId.value = id
  });
}

function setupSortable() {
  sortableMiddleware?.destroy();
  sortableMiddleware = undefined;
  if(!foldersSidebarShown.value || !scrollable.value)
    return;

  sortableMiddleware = getMiddleware();
  const element = scrollable.value;
  const scrollableAdapter = {
    container: element,
    scrollPositionProperty: 'scrollTop',
    get scrollPosition() {
      return element.scrollTop;
    },
    set scrollPosition(value) {
      element.scrollTop = value;
    }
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

async function syncMountState() {
  await nextTick();
  const shouldMount = foldersSidebarShown.value && !!scrollable.value;
  if(shouldMount && !mounted) {
    mounted = true;
    emit('mounted', {scrollable: scrollable.value});
  } else if(!shouldMount && mounted) {
    mounted = false;
    emit('unmounted');
  }
}

watch(foldersSidebarShown, async() => {
  await syncMountState();
  setupSortable();
}, {immediate: true});
watch(folderItems, (items) => {
  if(activeReorderId.value === undefined)
    orderedItems.value = items;
}, {deep: true});
watch(() => [selectedFolderId.value, folderItems.value], async() => {
  await nextTick();
  updateScrollableState();
}, {deep: true});

onMounted(() => {
  createReorderController();
  updateScrollableState();
  void syncMountState();
});
onBeforeUnmount(() => {
  sortableMiddleware?.destroy();
  if(mounted)
    emit('unmounted');
});
</script>

<template lang="pug">
template(v-if="foldersSidebarShown")
  .folders-sidebar__scrollable-position
    .folders-sidebar__scrollable.scrollable.scrollable-y.no-scrollbar(
      ref="scrollable"
      data-testid="folders-sidebar-list"
      :aria-label="foldersName"
      :class="scrollableClass"
      role="list"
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

    button.folders-sidebar__add-folders-button(
      v-if="canShowAddFolders"
      type="button"
      :style="addFoldersStyle"
      :aria-label="addFoldersName"
      :title="addFoldersName"
      @click="emit('add-folders', selectedFolderId)"
    )
      span.folders-sidebar__add-folders-button-icon.tgico(aria-hidden="true") {{ plusIcon }}
      .folders-sidebar__add-folders-button-name {{ addFoldersName }}

  FolderItem.folders-sidebar__menu-button.is-last(
    :icon="equalizerIcon"
    :label="foldersName"
    :title="foldersName"
    @click="emit('open-folders')"
  )
</template>
