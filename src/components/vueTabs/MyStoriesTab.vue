<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import type {LangPackKey} from '@lib/langPack';
import type {
  MyStoriesBridge,
  MyStoriesController,
  MyStoriesNavigation,
  MyStoriesPayload,
  MyStoriesSnapshot,
  MyStoriesTabBridge
} from '@components/vueTabs/myStoriesModel';
import {createMyStoriesController} from '@components/vueTabs/myStoriesModel';
import {mountLegacyAnimation} from '@components/vueTabs/legacyAnimation';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';

const props = defineProps<{
  tab: MyStoriesTabBridge,
  payload: MyStoriesPayload,
  bridge: MyStoriesBridge,
  navigation: MyStoriesNavigation
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = ref<MyStoriesSnapshot>({
  isArchive: !!props.payload.isArchive,
  chatId: props.payload.chatId,
  initialAlbumId: props.payload.initialAlbumId,
  showPlaceholder: !(props.payload.isArchive && !props.payload.chatId),
  placeholderVisible: !(props.payload.isArchive && !props.payload.chatId),
  archiveCaption: props.payload.isArchive && !props.payload.chatId ? 'ProfileStoriesArchiveHint' : undefined,
  storyCount: 0,
  isReady: false
});
const storiesHost = ref<HTMLDivElement>();
const placeholderHost = ref<HTMLDivElement>();
const animationHost = ref<HTMLDivElement>();
let controller: MyStoriesController;
let list: Awaited<ReturnType<MyStoriesBridge['createProfileList']>>;
let menu: Awaited<ReturnType<NonNullable<MyStoriesBridge['createMenu']>>>;
let animationCleanup: (() => void) | undefined;
let previousOnScrolledBottom: (() => void) | undefined;

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function openArchive() {
  void props.navigation.openArchive({
    ...props.payload,
    isArchive: true
  });
}

const isPlaceholderVisible = computed(() => snapshot.value.showPlaceholder && snapshot.value.placeholderVisible);

onMounted(async() => {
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

  if(snapshot.value.chatId && props.navigation.getArchiveCaption) {
    const caption = await props.navigation.getArchiveCaption(snapshot.value.chatId);
    if(!lifecycle.disposed) controller.setArchiveCaption(caption);
  }

  list = await props.bridge.createProfileList({
    payload: props.payload,
    tab: props.tab,
    onCountChange: (count) => controller.setStoryCount(count),
    onReady: () => controller.setReady()
  });
  if(lifecycle.disposed) {
    list.destroy();
    return;
  }
  storiesHost.value?.append(list.element);
  previousOnScrolledBottom = props.tab.scrollable.onScrolledBottom;
  props.tab.scrollable.onScrolledBottom = () => void list.actions.load();

  if(props.bridge.createMenu) {
    menu = await props.bridge.createMenu({
      payload: props.payload,
      tab: props.tab,
      list,
      onOpenArchive: openArchive
    });
    if(menu && !lifecycle.disposed) props.tab.header.append(menu.element);
  }

  if(props.bridge.loadAnimation && animationHost.value && !snapshot.value.isArchive) {
    animationCleanup = await props.bridge.loadAnimation(animationHost.value, props.payload);
  } else if(animationHost.value && !snapshot.value.isArchive) {
    try {
      animationCleanup = await mountLegacyAnimation({
        animationData: props.payload.animationData,
        container: animationHost.value,
        isDisposed: () => lifecycle.disposed,
        loop: false,
        autoplay: false,
        width: 100,
        height: 100
      });
    } catch(error) {
      if(!lifecycle.disposed) console.error('my stories animation error', error);
    }
  }
});

onBeforeUnmount(() => {
  props.tab.scrollable.onScrolledBottom = previousOnScrolledBottom;
  animationCleanup?.();
  menu?.destroy?.();
  list?.destroy();
  props.tab.container.classList.remove('with-border', 'chat-folders-container', 'archive-stories-container', 'my-stories-container');
  lifecycle.dispose();
  controller?.dispose();
});
</script>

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
