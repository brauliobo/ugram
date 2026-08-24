<script setup>import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {getIconContent} from '@components/icon';
import ripple from '@components/ripple';
import {getMiddleware} from '@helpers/middleware';
import wrapFolderTitle from '@components/wrappers/folderTitle';
import FolderAnimatedIcon from '@components/sidebarLeft/foldersSidebarContent/FolderAnimatedIcon.vue';
import {getFolderItemState} from '@components/sidebarLeft/foldersSidebarContent/folderItemModel';
import FolderReorderHandle from '@components/FolderReorderHandle.vue';
const props = defineProps({
    item: {type: Object, required: false},
    icon: {type: null, required: false},
    notifications: {type: Object, required: false},
    selectedFolderId: {type: Number, required: false},
    canReorder: {type: Boolean, default: false},
    reorderLocked: {type: Boolean, default: false},
    reorderActive: {type: Boolean, default: false}
});
const emit = defineEmits(['click', 'element-mounted', 'reorder-keydown']);
const rootElement = ref();
const titleElement = ref();
const iconFailed = ref(false);
const titleMiddleware = getMiddleware();
let rippleDispose;
const itemState = computed(() => {
    var _a;
    return getFolderItemState(props.item || {id: -1, notifications: props.notifications}, (_a = props.selectedFolderId) !== null && _a !== void 0 ? _a : -1);
});
const notifications = computed(() => { var _a; return ((_a = props.item) === null || _a === void 0 ? void 0 : _a.notifications) || props.notifications; });
const icon = computed(() => { var _a; return ((_a = props.item) === null || _a === void 0 ? void 0 : _a.icon) || props.icon || 'round_chats_filled'; });
const hasCustomIcon = computed(() => { var _a, _b; return !!(((_a = props.item) === null || _a === void 0 ? void 0 : _a.iconDocId) || ((_b = props.item) === null || _b === void 0 ? void 0 : _b.emojiIcon)); });
const showCustomIcon = computed(() => hasCustomIcon.value && !iconFailed.value);
const hasTitle = computed(() => { var _a, _b; return !!(((_a = props.item) === null || _a === void 0 ? void 0 : _a.name) || ((_b = props.item) === null || _b === void 0 ? void 0 : _b.title)); });
const iconContent = computed(() => getIconContent(icon.value));
const reorderLabel = computed(() => {
    var _a, _b, _c;
    const name = ((_a = props.item) === null || _a === void 0 ? void 0 : _a.name) || ((_c = (_b = props.item) === null || _b === void 0 ? void 0 : _b.title) === null || _c === void 0 ? void 0 : _c.text) || '';
    return `Move ${name}`;
});
const folderLabel = computed(() => reorderLabel.value.replace(/^Move /, ''));
function renderTitle() {
    var _a, _b;
    if(!titleElement.value)
        return;
    titleMiddleware.clean();
    titleElement.value.replaceChildren();
    if((_a = props.item) === null || _a === void 0 ? void 0 : _a.name) {
        titleElement.value.textContent = props.item.name;
        return;
    }
    if((_b = props.item) === null || _b === void 0 ? void 0 : _b.title) {
        titleElement.value.append(wrapFolderTitle(props.item.title, titleMiddleware.get(), true, {textColor: itemState.value.iconColor}));
    }
}
function handleClick() {
    emit('click');
}
function handleKeydown(event) {
    if(event.key !== 'Enter' && event.key !== ' ')
        return;
    event.preventDefault();
    handleClick();
}
watch(() => { var _a, _b; return [(_a = props.item) === null || _a === void 0 ? void 0 : _a.name, (_b = props.item) === null || _b === void 0 ? void 0 : _b.title, props.selectedFolderId]; }, renderTitle, {immediate: true, deep: true});
watch(() => { var _a, _b; return [(_a = props.item) === null || _a === void 0 ? void 0 : _a.iconDocId, (_b = props.item) === null || _b === void 0 ? void 0 : _b.emojiIcon]; }, () => {
    iconFailed.value = false;
});
onMounted(() => {
    var _a;
    if(rootElement.value) {
        rippleDispose = (_a = ripple(rootElement.value)) === null || _a === void 0 ? void 0 : _a.dispose;
        emit('element-mounted', rootElement.value);
    }
});
onBeforeUnmount(() => {
    rippleDispose === null || rippleDispose === void 0 ? void 0 : rippleDispose();
    titleMiddleware.destroy();
});
onMounted(() => {
    renderTitle();
});
</script>

<template lang="pug">
div.folders-sidebar__folder-item(
  ref="rootElement"
  :class="{'folders-sidebar__folder-item--selected': itemState.selected, 'cant-sort': reorderLocked}"
  :data-filter-id="item?.id"
  :data-testid="item ? `folder-item-${item.id}` : undefined"
  role="group"
)
  button.folders-sidebar__folder-activation(
    type="button"
    :aria-label="folderLabel"
    :aria-current="itemState.selected ? 'page' : undefined"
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
    div.folders-sidebar__folder-item-badge.badge.identity-circle.badge-18(
      v-if="itemState.hasNotifications && notifications"
      :class="`badge-${itemState.badgeColor}`"
    )
      span.identity-glyph {{ notifications.count }}
  FolderReorderHandle(
    v-if="item && canReorder"
    :label="reorderLabel"
    :active="reorderActive"
    @keydown="emit('reorder-keydown', $event)"
  )
</template>
