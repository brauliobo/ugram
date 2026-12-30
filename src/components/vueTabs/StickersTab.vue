<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import rootScope from '@lib/rootScope';
import StickerMedia from '@components/vueTabs/StickerMedia.vue';
import StickerSetPreview from '@components/vueTabs/StickerSetPreview.vue';
import {createStickersController} from '@components/vueTabs/stickersController';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import StandardSearchInput from '@/vue/common/StandardSearchInput.vue';

const props = defineProps({
  controllerFactory: {type: Function, required: false},
  eventSource: {type: Object, required: false},
  focusController: {type: Object, required: false},
  managers: {type: Object, required: false},
  mediaControllerFactory: {type: Function, required: false},
  navigation: {type: Object, required: false},
  tab: {type: Object, required: true}
});

const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const query = ref('');
const searchInput = shallowRef();
const previewSet = shallowRef();
const manager = props.managers || createManagerAccess().get('appStickersManager');
const controller = (props.controllerFactory || createStickersController)({
  manager,
  eventSource: props.eventSource || rootScope,
  onError: (error) => console.error('stickers tab error', error)
});
const snapshot = shallowRef(controller.getSnapshot());
const unsubscribe = controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
const isRTL = computed(() => {
  languageVersion.value;
  return i18n.getSnapshot().isRTL;
});

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function setKey(set) {
  return String(set.id);
}

function buttonLabel(set) {
  return t(snapshot.value.installed[setKey(set)] ? 'Stickers.SearchAdded' : 'Stickers.SearchAdd');
}

function search(value) {
  if(typeof value === 'string') {
    query.value = value;
  }
  void controller.load(query.value);
}

function focusSearch() {
  searchInput.value?.focus();
}

async function sendDocument(document, target) {
  if(!props.navigation)
    return false;
  const sent = await props.navigation.sendDocument(document, target);
  const closeAfterSend = typeof props.navigation.closeAfterSend === 'function' ?
    await props.navigation.closeAfterSend() :
    props.navigation.closeAfterSend;
  if(sent && closeAfterSend)
    await props.navigation.closeSidebar();
  return sent;
}

onMounted(() => {
  props.tab.container.id = 'stickers-container';
  props.tab.container.classList.add('chatlist-container');
  props.focusController?.set(focusSearch);
  void props.navigation?.ensureSidebarOpen?.();
  void controller.load();
  i18n.subscribe(() => languageVersion.value++, lifecycle);
  void nextTick(focusSearch);
});

onBeforeUnmount(() => {
  previewSet.value = undefined;
  unsubscribe();
  controller.dispose();
  props.tab.container.classList.remove('chatlist-container');
  props.focusController?.clear(focusSearch);
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.stickers-tab(data-testid="stickers-tab" :dir="isRTL ? 'rtl' : 'ltr'" :aria-busy="snapshot.status === 'loading' || snapshot.isLoading")
  .input-wrapper.stickers-search
    StandardSearchInput(
      ref="searchInput"
      input-id="stickers-search"
      input-test-id="stickers-search"
      :model-value="query"
      :placeholder="t('Search')"
      :aria-label="t('Search')"
      @update:model-value="search"
    )
  .stickers-tab-status(v-if="snapshot.status === 'loading' && !snapshot.sets.length" role="status" data-testid="stickers-loading") {{ t('Loading') }}
  .stickers-tab-status(v-else-if="snapshot.status === 'error'" role="alert" data-testid="stickers-error") {{ t('Error.AnError') }}
  .stickers-tab-status(v-else-if="snapshot.status === 'empty'" role="status" data-testid="stickers-empty") {{ t('GroupStickers.NotFound') }}
  .sticker-sets(v-else="" data-testid="sticker-sets")
    article.sticker-set(v-for="set in snapshot.sets" :key="setKey(set)" :data-sticker-set="setKey(set)")
      .sticker-set-header
        button.sticker-set-details(type="button" :aria-label="set.title" :data-testid="`sticker-set-preview-${setKey(set)}`" @click="previewSet = set")
          .sticker-set-name {{ set.title }}
          .sticker-set-count {{ t('Stickers', [set.count]) }}
        button.btn-primary.btn-color-primary.sticker-set-button(
          type="button"
          :class="{gray: snapshot.installed[setKey(set)]}"
          :disabled="snapshot.changing[setKey(set)]"
          :data-testid="`sticker-set-install-${setKey(set)}`"
          @click="controller.toggle(set)"
        ) {{ buttonLabel(set) }}
      .sticker-set-stickers
        button.sticker-set-sticker(
          v-for="document in (snapshot.documents[setKey(set)] || []).slice(0, 5)"
          :key="String(document.id)"
          type="button"
          :aria-label="t('StickersName')"
          :data-testid="`sticker-${setKey(set)}-${String(document.id)}`"
          @click="sendDocument(document.id, $event.currentTarget)"
        )
          StickerMedia(:document="document" :manager="manager" :controller-factory="mediaControllerFactory" :size="68" group="STICKERS-SEARCH")
  StickerSetPreview(
    v-if="previewSet"
    :set="previewSet"
    :manager="manager"
    :event-source="eventSource || rootScope"
    :media-controller-factory="mediaControllerFactory"
    :on-send-document="sendDocument"
    :close-after-send="navigation?.closeAfterSend || false"
    @close="previewSet = undefined"
    @error="(error) => console.error('sticker preview error', error)"
  )
</template>

<style scoped>
.stickers-tab-status {
  display: grid;
  min-height: var(--ds-size-160);
  place-items: center;
  padding: var(--ds-space-4);
  color: var(--secondary-text-color);
  text-align: center;
}

.sticker-set-details,
.sticker-set-sticker {
  border: 0;
  background: transparent;
  color: inherit;
}

.sticker-set-details {
  min-width: 0;
  padding: 0;
  text-align: start;
}

.sticker-set-sticker {
  padding: 0;
  border-radius: var(--ds-radius-md);
  cursor: pointer;
}

.sticker-set-sticker:hover,
.sticker-set-sticker:focus-visible {
  background: var(--ds-hover-surface);
}
</style>
