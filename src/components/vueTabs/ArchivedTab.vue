<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {i18n} from '@lib/langPack';
import {FOLDER_ID_ARCHIVE, type REAL_FOLDER_ID} from '@appManagers/constants';
import type {
  ArchivedBridge,
  ArchivedController,
  ArchivedDialogListHandle,
  ArchivedPayload,
  ArchivedSnapshot,
  ArchivedStoriesHandle,
  ArchivedTabBridge
} from '@components/vueTabs/archivedModel';
import {createArchivedController} from '@components/vueTabs/archivedModel';

const props = withDefaults(defineProps<{
  tab: ArchivedTabBridge,
  payload?: ArchivedPayload,
  bridge: ArchivedBridge
}>(), {
  payload: () => ({})
});

const snapshot = ref<ArchivedSnapshot>({
  filterId: FOLDER_ID_ARCHIVE,
  previousFilterId: props.payload.previousFilterId || FOLDER_ID_ARCHIVE,
  isReady: false,
  isRestored: false
});
const storiesHost = ref<HTMLDivElement>();
let controller: ArchivedController;
let dialogList: ArchivedDialogListHandle;
let stories: ArchivedStoriesHandle;
let menu: {element: HTMLElement, destroy?: () => void};

onMounted(async() => {
  props.tab.container.id = 'chats-archived-container';
  props.tab.container.classList.add('archived-tab');
  props.tab.header.classList.add('can-have-forum');
  props.tab.content.classList.add('can-have-forum');
  props.tab.title.replaceChildren(i18n('ArchivedChats'));

  controller = createArchivedController({
    filterId: FOLDER_ID_ARCHIVE,
    previousFilterId: props.payload.previousFilterId as REAL_FOLDER_ID,
    bridge: props.bridge
  });
  snapshot.value = controller.getSnapshot();
  dialogList = await controller.open();
  if(!dialogList) return;

  const replacement = dialogList.scrollable.container;
  props.tab.scrollable.container.replaceWith(replacement);
  dialogList.scrollable.attachBorderListeners(props.tab.container);

  const container = document.createElement('div');
  container.className = 'stories-list';
  storiesHost.value?.after(container);
  stories = await props.bridge.mountStoriesList({
    container,
    foldInto: props.tab.title,
    setScrolledOn: props.tab.container,
    getScrollable: () => dialogList.scrollable.container,
    listenWheelOn: props.tab.content,
    onExpand: () => props.tab.container.classList.add('scrolled-start')
  });
  menu = await props.bridge.createMenu(props.tab);
  props.tab.header.append(menu.element);
  snapshot.value = controller.getSnapshot();
});

onBeforeUnmount(async() => {
  menu?.destroy?.();
  stories?.destroy();
  await controller?.dispose();
  props.tab.container.classList.remove('archived-tab', 'scrolled-start');
});
</script>

<template lang="pug">
div.archived-tab-content(data-testid="archived-tab" :data-ready="snapshot.isReady")
  div(ref="storiesHost" class="stories-list-host")
</template>
