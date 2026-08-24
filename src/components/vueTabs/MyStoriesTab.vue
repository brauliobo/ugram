<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { createMyStoriesController } from '@components/vueTabs/myStoriesModel';
import { mountLegacyAnimation } from '@components/vueTabs/legacyAnimation';
import { createAdapterLifecycle, createI18nAdapter } from '@/vue/adapters';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    bridge: { type: Object, required: true },
    navigation: { type: Object, required: true }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = ref({
    isArchive: !!props.payload.isArchive,
    chatId: props.payload.chatId,
    initialAlbumId: props.payload.initialAlbumId,
    showPlaceholder: !(props.payload.isArchive && !props.payload.chatId),
    placeholderVisible: !(props.payload.isArchive && !props.payload.chatId),
    archiveCaption: props.payload.isArchive && !props.payload.chatId ? 'ProfileStoriesArchiveHint' : undefined,
    storyCount: 0,
    isReady: false
});
const storiesHost = ref();
const placeholderHost = ref();
const animationHost = ref();
let controller;
let list;
let menu;
let animationCleanup;
let previousOnScrolledBottom;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function openArchive() {
    void props.navigation.openArchive(Object.assign(Object.assign({}, props.payload), { isArchive: true }));
}
const isPlaceholderVisible = computed(() => snapshot.value.showPlaceholder && snapshot.value.placeholderVisible);
onMounted(() => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    props.tab.header.classList.add('with-border');
    props.tab.container.classList.add('chat-folders-container', `${snapshot.value.isArchive ? 'archive' : 'my'}-stories-container`);
    controller = createMyStoriesController(props.payload);
    snapshot.value = controller.getSnapshot();
    lifecycle.onDispose(controller.subscribe((nextSnapshot) => {
        snapshot.value = nextSnapshot;
    }));
    i18nAdapter.subscribe(() => {
        languageVersion.value++;
    }, lifecycle);
    if (snapshot.value.chatId && props.navigation.getArchiveCaption) {
        const caption = yield props.navigation.getArchiveCaption(snapshot.value.chatId);
        if (!lifecycle.disposed)
            controller.setArchiveCaption(caption);
    }
    list = yield props.bridge.createProfileList({
        payload: props.payload,
        tab: props.tab,
        onCountChange: (count) => controller.setStoryCount(count),
        onReady: () => controller.setReady()
    });
    if (lifecycle.disposed) {
        list.destroy();
        return;
    }
    (_a = storiesHost.value) === null || _a === void 0 ? void 0 : _a.append(list.element);
    previousOnScrolledBottom = props.tab.scrollable.onScrolledBottom;
    props.tab.scrollable.onScrolledBottom = () => void list.actions.load();
    if (props.bridge.createMenu) {
        menu = yield props.bridge.createMenu({
            payload: props.payload,
            tab: props.tab,
            list,
            onOpenArchive: openArchive
        });
        if (menu && !lifecycle.disposed)
            props.tab.header.append(menu.element);
    }
    if (props.bridge.loadAnimation && animationHost.value && !snapshot.value.isArchive) {
        animationCleanup = yield props.bridge.loadAnimation(animationHost.value, props.payload);
    }
    else if (animationHost.value && !snapshot.value.isArchive) {
        try {
            animationCleanup = yield mountLegacyAnimation({
                animationData: props.payload.animationData,
                container: animationHost.value,
                isDisposed: () => lifecycle.disposed,
                loop: false,
                autoplay: false,
                width: 100,
                height: 100
            });
        }
        catch (error) {
            if (!lifecycle.disposed)
                console.error('my stories animation error', error);
        }
    }
}));
onBeforeUnmount(() => {
    var _a;
    props.tab.scrollable.onScrolledBottom = previousOnScrolledBottom;
    animationCleanup === null || animationCleanup === void 0 ? void 0 : animationCleanup();
    (_a = menu === null || menu === void 0 ? void 0 : menu.destroy) === null || _a === void 0 ? void 0 : _a.call(menu);
    list === null || list === void 0 ? void 0 : list.destroy();
    props.tab.container.classList.remove('with-border', 'chat-folders-container', 'archive-stories-container', 'my-stories-container');
    lifecycle.dispose();
    controller === null || controller === void 0 ? void 0 : controller.dispose();
});</script>

<template lang="pug">
div.my-stories-tab(data-testid="my-stories-tab" :data-ready="snapshot.isReady" :data-mode="snapshot.isArchive ? 'archive' : 'profile'")
  .my-stories-content
    .stories-archive-caption(v-if="snapshot.archiveCaption" data-testid="my-stories-caption") {{ t(snapshot.archiveCaption) }}
    .search-super(ref="storiesHost" data-testid="my-stories-list")
    .my-stories-placeholder(v-if="isPlaceholderVisible" ref="placeholderHost" data-testid="my-stories-placeholder")
      .sticker-container(ref="animationHost")
      .caption {{ t('MyStories.Subtitle') }}
      button.btn-primary.btn-color-primary.btn-control(
        type="button"
        data-testid="my-stories-open-archive"
        @click="openArchive"
      )
        span {{ t('MyStories.ShowArchive') }}
</template>
