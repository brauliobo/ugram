<script setup vapor>
import {computed, ref, watch} from 'vue';
import {getIconContent} from '@components/icon';
import FolderAnimatedIcon from '@components/sidebarLeft/foldersSidebarContent/FolderAnimatedIcon.vue';
import {getFolderItemState} from '@components/sidebarLeft/foldersSidebarContent/folderItemModel';
import FolderReorderHandle from '@components/FolderReorderHandle.vue';
import FolderTitle from '@components/sidebarLeft/foldersSidebarContent/FolderTitle.vue';

const props = defineProps({
  item: {type: Object, required: false},
  icon: {type: null, required: false},
  label: {type: String, required: false},
  title: {type: String, required: false},
  selectedFolderId: {type: Number, required: false},
  canReorder: {type: Boolean, default: false},
  reorderLocked: {type: Boolean, default: false},
  reorderActive: {type: Boolean, default: false}
});

const emit = defineEmits(['click', 'reorder-keydown']);
const iconFailed = ref(false);
const itemState = computed(() => getFolderItemState(
  props.item || {id: -1},
  props.selectedFolderId ?? -1
));
const notifications = computed(() => props.item?.notifications);
const icon = computed(() => props.item?.icon || props.icon || 'round_chats_filled');
const hasCustomIcon = computed(() => !!(props.item?.iconDocId || props.item?.emojiIcon));
const showCustomIcon = computed(() => hasCustomIcon.value && !iconFailed.value);
const folderName = computed(() => props.item?.name || props.item?.title?.text || '');
const folderLabel = computed(() => props.label || folderName.value);
const reorderLabel = computed(() => `Move ${folderName.value}`);
const iconContent = computed(() => getIconContent(icon.value));

watch(() => [props.item?.iconDocId, props.item?.emojiIcon], () => iconFailed.value = false);
</script>

<template lang="pug">
div.folders-sidebar__folder-item(
  :class="{'folders-sidebar__folder-item--selected': itemState.selected, 'cant-sort': reorderLocked}"
  :data-filter-id="item?.id"
  :data-testid="item ? `folder-item-${item.id}` : undefined"
  :role="item ? 'listitem' : undefined"
)
  button.folders-sidebar__folder-activation(
    type="button"
    :aria-label="folderLabel"
    :aria-current="itemState.selected ? 'page' : undefined"
    :title="title"
    @click="emit('click')"
  )
    FolderAnimatedIcon(
      v-if="showCustomIcon"
      :doc-id="item?.iconDocId"
      :emoji="item?.emojiIcon"
      :color="itemState.iconColor"
      :size="32"
      :dont-animate="item?.dontAnimate"
      @fail="iconFailed = true"
    )
    span.folders-sidebar__folder-item-icon.tgico(v-else) {{ iconContent }}
    .folders-sidebar__folder-item-name(v-if="folderName" aria-hidden="true")
      FolderTitle(
        v-if="item?.title"
        :title="item.title"
        :color="itemState.iconColor"
        :dont-animate="item?.dontAnimate"
      )
      template(v-else) {{ folderName }}
    .folders-sidebar__folder-item-badge.badge.identity-circle.badge-18(
      v-if="itemState.hasNotifications && notifications"
      :class="`badge-${itemState.badgeColor}`"
      aria-hidden="true"
    )
      span.identity-glyph {{ notifications.count }}
  FolderReorderHandle(
    v-if="item && canReorder"
    :label="reorderLabel"
    :active="reorderActive"
    @keydown="emit('reorder-keydown', $event)"
  )
</template>
