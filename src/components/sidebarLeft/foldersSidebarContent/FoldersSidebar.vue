<script setup lang="ts">
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {getIconContent} from '@components/icon';
import ripple from '@components/ripple';
import {REAL_FOLDERS} from '@appManagers/constants';
import I18n from '@lib/langPack';
import FolderItem from '@components/sidebarLeft/foldersSidebarContent/FolderItem.vue';
import type {FoldersSidebarState} from '@components/sidebarLeft/foldersSidebarContent/folderItemModel';

const props = defineProps<{
  state: FoldersSidebarState
}>();

const emit = defineEmits<{
  'folder-click': [folderId: number],
  'add-folders': [folderId: number],
  'open-folders': [],
  mounted: [refs: {
    backgroundCanvas: HTMLCanvasElement,
    menuButton: HTMLDivElement,
    scrollable: HTMLDivElement
  }],
  unmounted: []
}>();

const backgroundCanvas = ref<HTMLCanvasElement>();
const menuButton = ref<HTMLDivElement>();
const scrollable = ref<HTMLDivElement>();
const addFoldersButton = ref<HTMLDivElement>();
const canShowAddFolders = ref(false);
const addFoldersOffset = ref(0);
const scrolledStart = ref(true);
const scrolledEnd = ref(true);
const menuIcon: Icon = 'menu';
const equalizerIcon: Icon = 'equalizer';
const plusIcon = getIconContent('plus');
const menuName = 'Open menu';
const foldersName = I18n.format('Filters', true);
const addFoldersName = I18n.format('ChatList.Filter.Include.AddChat', true);
let mounted = false;
let addFoldersRippleDispose: (() => void) | undefined;

const scrollableClass = computed(() => ({
  'scrollable-y-bordered': true,
  'scrolled-start': scrolledStart.value,
  'scrolled-end': scrolledEnd.value
}));

const addFoldersStyle = computed<Record<string, string>>(() => ({
  '--offset': String(addFoldersOffset.value)
}));

function updateScrollEdges() {
  if(!scrollable.value) return;

  scrolledStart.value = scrollable.value.scrollTop <= 0;
  scrolledEnd.value = scrollable.value.scrollTop + scrollable.value.clientHeight >= scrollable.value.scrollHeight - 1;
}

function updateCanShowAddFolders() {
  if(!scrollable.value) return;

  const selectedFolderId = props.state.selectedFolderId;
  const selectedItem = props.state.folderItems.find(({id}) => id === selectedFolderId);
  if(!selectedItem || !selectedFolderId || REAL_FOLDERS.has(selectedFolderId) || selectedItem.chatsCount !== 0) {
    canShowAddFolders.value = false;
    return;
  }

  const selectedElement = scrollable.value.querySelector<HTMLElement>(`[data-filter-id="${selectedFolderId}"]`);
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

function handleAddFoldersKeydown(event: KeyboardEvent) {
  if(event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  emit('add-folders', props.state.selectedFolderId);
}

async function syncMountState() {
  await nextTick();

  const shouldMount = !!props.state.visible && !!backgroundCanvas.value && !!menuButton.value && !!scrollable.value;
  if(shouldMount && !mounted) {
    mounted = true;
    emit('mounted', {
      backgroundCanvas: backgroundCanvas.value,
      menuButton: menuButton.value,
      scrollable: scrollable.value
    });
  } else if(!shouldMount && mounted) {
    mounted = false;
    emit('unmounted');
  }
}

watch(() => props.state.visible, syncMountState, {immediate: true});
watch(
  () => [props.state.selectedFolderId, props.state.folderItems],
  async() => {
    await nextTick();
    updateScrollableState();
  },
  {deep: true}
);

watch(canShowAddFolders, async(visible) => {
  await nextTick();
  addFoldersRippleDispose?.();
  addFoldersRippleDispose = undefined;
  if(visible && addFoldersButton.value) {
    addFoldersRippleDispose = ripple(addFoldersButton.value)?.dispose;
  }
});

onMounted(() => {
  updateScrollableState();
  void syncMountState();
});

onBeforeUnmount(() => {
  addFoldersRippleDispose?.();
  if(mounted) emit('unmounted');
});
</script>

<template lang="pug">
template(v-if="state.visible")
  .folders-sidebar__background(aria-hidden="true")
    canvas.folders-sidebar__background-gradient(ref="backgroundCanvas")

  FolderItem.folders-sidebar__menu-button.is-first(
    :icon="menuIcon"
    :notifications="{count: state.allNotificationsCount, muted: false}"
    :aria-label="menuName"
    :title="menuName"
    @element-mounted="menuButton = $event"
  )

  .folders-sidebar__scrollable-position
    div.folders-sidebar__scrollable.scrollable.scrollable-y.no-scrollbar(
      ref="scrollable"
      data-testid="folders-sidebar-list"
      :class="scrollableClass"
      @scroll.passive="updateScrollableState"
    )
      FolderItem(
        v-for="item in state.folderItems"
        :key="item.id"
        :item="item"
        :selected-folder-id="state.selectedFolderId"
        @click="emit('folder-click', item.id)"
      )

    .folders-sidebar__add-folders-button(
      v-if="canShowAddFolders"
      ref="addFoldersButton"
      :style="addFoldersStyle"
      :aria-label="addFoldersName"
      :title="addFoldersName"
      role="button"
      tabindex="0"
      @click="emit('add-folders', state.selectedFolderId)"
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
