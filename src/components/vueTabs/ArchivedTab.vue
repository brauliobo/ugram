<script setup vapor>var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {i18n} from '@lib/langPack';
import {getIconContent} from '@components/icon';
import {FOLDER_ID_ARCHIVE} from '@appManagers/constants';
import {createArchivedController} from '@components/vueTabs/archivedModel';
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: false, default: () => ({})},
    adapter: {type: Object, required: true}
});
const snapshot = ref({
    filterId: FOLDER_ID_ARCHIVE,
    previousFilterId: props.payload.previousFilterId || FOLDER_ID_ARCHIVE,
    isReady: false,
    isRestored: false,
    itemCount: 0,
    isEmpty: false
});
const root = ref();
const menuOpen = ref(false);
let controller;
let dialogList;
let unsubscribe;
let rootParent;
function t(key) {
    return i18n(key).textContent;
}
function closeMenu() {
    menuOpen.value = false;
}
function markAllAsRead() {
    closeMenu();
    void props.adapter.markAllAsRead();
}
function openSettings() {
    closeMenu();
    props.adapter.openSettings();
}
onMounted(() => __awaiter(void 0, void 0, void 0, function* () {
    props.tab.container.id = 'chats-archived-container';
    props.tab.container.classList.add('archived-tab');
    props.tab.header.classList.add('can-have-forum');
    props.tab.content.classList.add('can-have-forum');
    props.tab.title.replaceChildren(i18n('ArchivedChats'));
    rootParent = root.value?.parentNode;
    controller = createArchivedController({
        filterId: FOLDER_ID_ARCHIVE,
        previousFilterId: props.payload.previousFilterId,
        bridge: props.adapter
    });
    unsubscribe = controller.subscribe((next) => snapshot.value = next);
    dialogList = yield controller.open();
    if(!dialogList)
        return;
    const replacement = dialogList.scrollable.container;
    props.tab.scrollable.container.replaceWith(replacement);
    if(root.value)
        replacement.prepend(root.value);
    dialogList.scrollable.attachBorderListeners(props.tab.container);
}));
onBeforeUnmount(() => __awaiter(void 0, void 0, void 0, function* () {
    if(root.value && rootParent && root.value.parentNode !== rootParent)
        rootParent.append(root.value);
    unsubscribe === null || unsubscribe === void 0 ? void 0 : unsubscribe();
    yield (controller === null || controller === void 0 ? void 0 : controller.dispose());
    props.tab.container.classList.remove('archived-tab', 'scrolled-start');
}));
</script>

<template lang="pug">
Teleport(:to="tab.header")
  .archived-tab-actions
    button.btn-icon(type="button" data-testid="archived-menu" :aria-label="t('More')" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen")
      span.tgico.tgico-more {{ getIconContent('more') }}
    .btn-menu.bottom-left.active(v-if="menuOpen" role="menu" data-testid="archived-menu-options")
      button.btn-menu-item(type="button" role="menuitem" data-testid="archived-mark-read" @click="markAllAsRead") {{ t('MarkAllAsRead') }}
      button.btn-menu-item(type="button" role="menuitem" data-testid="archived-open-settings" @click="openSettings") {{ t('ArchiveSettings') }}
div.archived-tab-content(ref="root" data-testid="archived-tab" :data-ready="snapshot.isReady" :aria-busy="!snapshot.isReady")
  .archived-tab-state(v-if="!snapshot.isReady" role="status") {{ t('Loading') }}
  .archived-tab-state(v-else-if="snapshot.isEmpty" role="status")
    strong {{ t('FilterNoChatsToDisplay') }}
    span {{ t('FilterNoChatsToDisplayInfo') }}
</template>
