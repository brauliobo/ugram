<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { i18n } from '@lib/langPack';
import { FOLDER_ID_ARCHIVE } from '@appManagers/constants';
import { createArchivedController } from '@components/vueTabs/archivedModel';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: false, default: () => ({}) },
    bridge: { type: Object, required: true }
});
const snapshot = ref({
    filterId: FOLDER_ID_ARCHIVE,
    previousFilterId: props.payload.previousFilterId || FOLDER_ID_ARCHIVE,
    isReady: false,
    isRestored: false
});
const storiesHost = ref();
let controller;
let dialogList;
let stories;
let menu;
onMounted(() => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    props.tab.container.id = 'chats-archived-container';
    props.tab.container.classList.add('archived-tab');
    props.tab.header.classList.add('can-have-forum');
    props.tab.content.classList.add('can-have-forum');
    props.tab.title.replaceChildren(i18n('ArchivedChats'));
    controller = createArchivedController({
        filterId: FOLDER_ID_ARCHIVE,
        previousFilterId: props.payload.previousFilterId,
        bridge: props.bridge
    });
    snapshot.value = controller.getSnapshot();
    dialogList = yield controller.open();
    if (!dialogList)
        return;
    const replacement = dialogList.scrollable.container;
    props.tab.scrollable.container.replaceWith(replacement);
    dialogList.scrollable.attachBorderListeners(props.tab.container);
    const container = document.createElement('div');
    container.className = 'stories-list';
    (_a = storiesHost.value) === null || _a === void 0 ? void 0 : _a.after(container);
    stories = yield props.bridge.mountStoriesList({
        container,
        foldInto: props.tab.title,
        setScrolledOn: props.tab.container,
        getScrollable: () => dialogList.scrollable.container,
        listenWheelOn: props.tab.content,
        onExpand: () => props.tab.container.classList.add('scrolled-start')
    });
    menu = yield props.bridge.createMenu(props.tab);
    props.tab.header.append(menu.element);
    snapshot.value = controller.getSnapshot();
}));
onBeforeUnmount(() => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    (_a = menu === null || menu === void 0 ? void 0 : menu.destroy) === null || _a === void 0 ? void 0 : _a.call(menu);
    stories === null || stories === void 0 ? void 0 : stories.destroy();
    yield (controller === null || controller === void 0 ? void 0 : controller.dispose());
    props.tab.container.classList.remove('archived-tab', 'scrolled-start');
}));</script>

<template lang="pug">
div.archived-tab-content(data-testid="archived-tab" :data-ready="snapshot.isReady")
  div(ref="storiesHost" class="stories-list-host")
</template>
