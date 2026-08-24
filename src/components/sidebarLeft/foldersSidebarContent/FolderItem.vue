<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {getIconContent} from '@components/icon';
import ripple from '@components/ripple';
import {getMiddleware} from '@helpers/middleware';
import wrapFolderTitle from '@components/wrappers/folderTitle';
import FolderAnimatedIcon from '@components/sidebarLeft/foldersSidebarContent/FolderAnimatedIcon.vue';
import {getFolderItemState, type FolderItemViewModel} from '@components/sidebarLeft/foldersSidebarContent/folderItemModel';

const props = defineProps<{
  item?: FolderItemViewModel,
  icon?: Icon,
  notifications?: {
    count: number,
    muted: boolean
  },
  selectedFolderId?: number
}>();

const emit = defineEmits<{
  click: [],
  'element-mounted': [element: HTMLDivElement]
}>();

const rootElement = ref<HTMLDivElement>();
const titleElement = ref<HTMLDivElement>();
const iconFailed = ref(false);
const titleMiddleware = getMiddleware();
let rippleDispose: (() => void) | undefined;

const itemState = computed(() => getFolderItemState(
  props.item || {id: -1, notifications: props.notifications},
  props.selectedFolderId ?? -1
));

const notifications = computed(() => props.item?.notifications || props.notifications);
const icon = computed(() => props.item?.icon || props.icon || 'round_chats_filled');
const hasCustomIcon = computed(() => !!(props.item?.iconDocId || props.item?.emojiIcon));
const showCustomIcon = computed(() => hasCustomIcon.value && !iconFailed.value);
const hasTitle = computed(() => !!(props.item?.name || props.item?.title));
const iconContent = computed(() => getIconContent(icon.value));

function renderTitle() {
  if(!titleElement.value) return;

  titleMiddleware.clean();
  titleElement.value.replaceChildren();

  if(props.item?.name) {
    titleElement.value.textContent = props.item.name;
    return;
  }

  if(props.item?.title) {
    titleElement.value.append(wrapFolderTitle(
      props.item.title,
      titleMiddleware.get(),
      true,
      {textColor: itemState.value.iconColor}
    ));
  }
}

function handleClick() {
  emit('click');
}

function handleKeydown(event: KeyboardEvent) {
  if(event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  handleClick();
}

watch(
  () => [props.item?.name, props.item?.title, props.selectedFolderId],
  renderTitle,
  {immediate: true, deep: true}
);

watch(
  () => [props.item?.iconDocId, props.item?.emojiIcon],
  () => {
    iconFailed.value = false;
  }
);

onMounted(() => {
  if(rootElement.value) {
    rippleDispose = ripple(rootElement.value)?.dispose;
    emit('element-mounted', rootElement.value);
  }
});

onBeforeUnmount(() => {
  rippleDispose?.();
  titleMiddleware.destroy();
});

onMounted(() => {
  renderTitle();
});
</script>

<template lang="pug">
div.folders-sidebar__folder-item(
  ref="rootElement"
  :class="{'folders-sidebar__folder-item--selected': itemState.selected}"
  :data-filter-id="item?.id"
  :data-testid="item ? `folder-item-${item.id}` : undefined"
  :aria-current="itemState.selected ? 'page' : undefined"
  role="button"
  tabindex="0"
  @click="handleClick"
  @keydown="handleKeydown"
)
  FolderAnimatedIcon(
    v-if="showCustomIcon"
    :doc-id="item?.iconDocId"
    :emoji="item?.emojiIcon"
    :color="itemState.iconColor"
    :size="30"
    :dont-animate="item?.dontAnimate"
    @fail="iconFailed = true"
  )
  span.folders-sidebar__folder-item-icon.tgico(v-else) {{ iconContent }}
  div.folders-sidebar__folder-item-name(v-if="hasTitle" ref="titleElement")
  div.folders-sidebar__folder-item-badge.badge.badge-18(
    v-if="itemState.hasNotifications && notifications"
    :class="`badge-${itemState.badgeColor}`"
  ) {{ notifications.count }}
</template>
