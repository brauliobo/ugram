<script setup>
import {onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import Checkbox from '@/vue/common/inputs/Checkbox.vue';
import {toastNew} from '@components/toast';
import Button from '@/vue/common/buttons/Button.vue';
import TogglePill from '@/vue/common/buttons/TogglePill.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import createContextMenu from '@helpers/dom/createContextMenu';
import {getMiddleware} from '@helpers/middleware';
import wrapSticker from '@components/wrappers/sticker';
import StarGiftsGrid from '@components/stargifts/StarGiftsGrid.vue';
import {ALL_COLLECTIONS_ID} from '@components/stargifts/profileStore';
import backend from '@backend';

const props = defineProps({
  controller: {type: Object, required: true},
  onAddGifts: {type: Function, required: true},
  onCollectionMenu: {type: Function, required: true},
  onCreateCollection: {type: Function, required: true},
  onOpenGift: {type: Function, required: true},
  scrollParent: {type: Object, default: undefined}
});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = shallowRef(props.controller.getSnapshot());
const collectionsRef = ref();
const collectionIconMiddleware = getMiddleware();
let unsubscribe;
let collectionMenu;
let activeCollection;
const scrollPositions = new Map();
let scrollDiff = 0;

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function toggleNotifications(enabled) {
  props.controller.actions.setNotifications(enabled).catch(() => toastNew({langPackKey: 'Error.AnError'}));
}

function setCollection(id) {
  const current = snapshot.value.chosenCollection;
  if(id === current)
    return;
  const collections = snapshot.value.collections || [];
  const oldIndex = current === ALL_COLLECTIONS_ID ? -1 : collections.findIndex((item) => backend.model.gift.collectionId(item) === current);
  const newIndex = id === ALL_COLLECTIONS_ID ? -1 : collections.findIndex((item) => backend.model.gift.collectionId(item) === id);
  const scrollable = props.controller.scrollParent || props.scrollParent;
  const oldScrollTop = scrollable?.scrollTop || 0;
  const oldScroll = Math.max(0, oldScrollTop - 56);
  scrollPositions.set(current, oldScroll);
  props.controller.actions.setFilters({chosenCollection: id});
  const nextScroll = scrollPositions.get(id) || 0;
  const targetScrollTop = nextScroll + 56;
  scrollDiff = newIndex === oldIndex ? 0 : targetScrollTop - oldScrollTop;
  if(scrollable)
    scrollable.scrollTop = targetScrollTop;
}

function collectionIcon(collection) {
  return collection.icon ? String(backend.model.gift.collectionId(collection)) : '';
}

function renderCollectionIcons() {
  const collections = snapshot.value.collections || [];
  for(const collection of collections) {
    const target = collectionsRef.value?.querySelector(`[data-collection-icon="${collectionIcon(collection)}"]`);
    if(!target || target.dataset.rendered)
      continue;
    target.dataset.rendered = 'true';
    void wrapSticker({
      doc: collection.icon,
      div: target,
      middleware: collectionIconMiddleware.get(),
      width: 24,
      height: 24,
      play: false,
      loop: false,
      withoutPreloader: true
    });
  }
}

function attachCollectionMenu() {
  if(collectionMenu || !collectionsRef.value)
    return;
  collectionMenu = createContextMenu({
    listenTo: collectionsRef.value,
    findElement: (event) => event.target.closest('[data-collection-id]'),
    onOpen: (event, target) => {
      const id = Number(target?.dataset.collectionId);
      activeCollection = (snapshot.value.collections || []).find((item) => backend.model.gift.collectionId(item) === id);
    },
    buttons: [],
    filterButtons: (buttons) => activeCollection ? props.onCollectionMenu(activeCollection) : buttons
  });
}

onMounted(() => {
  unsubscribe = props.controller.subscribe((next) => snapshot.value = next);
  void props.controller.actions.loadNext();
});

watch(collectionsRef, (el) => {
  if(!el) {
    collectionMenu?.destroy();
    collectionMenu = undefined;
    return;
  }
  attachCollectionMenu();
  renderCollectionIcons();
}, {flush: 'post', immediate: true});

watch(() => snapshot.value.collections, () => {
  renderCollectionIcons();
}, {flush: 'post'});

watch(() => snapshot.value.chosenCollection, () => {
  const scrollable = props.controller.scrollParent || props.scrollParent;
  if(scrollDiff && scrollable) {
    scrollable.scrollTop += scrollDiff;
    scrollDiff = 0;
  }
}, {flush: 'post'});

onBeforeUnmount(() => {
  unsubscribe?.();
  collectionMenu?.destroy();
  collectionIconMiddleware.destroy();
  i18n.dispose?.();
});
</script>

<template lang="pug">
Stack.stargifts-profile-tab(
  direction="column"
  gap="none"
  :class="{'has-collections': snapshot.hasCollections}"
  data-testid="stargifts-profile-tab"
)
  Checkbox.gift-notifications(
    v-if="snapshot.canManageGifts && snapshot.notifications !== undefined && backend.supports('payments.gifts')"
    variant="toggle"
    input-test-id="gift-notifications"
    :label="t('StarGiftNotifications')"
    :checked="snapshot.notifications"
    :disabled="snapshot.saving"
    @change="toggleNotifications"
  )
  .stargift-collection-tabs(v-if="snapshot.hasCollections" ref="collectionsRef" role="tablist")
    TogglePill.stargift-collection-chip(
      variant="subtle"
      role="tab"
      data-collection-id="-1"
      :active="snapshot.chosenCollection === -1"
      :class="{active: snapshot.chosenCollection === -1}"
      :aria-selected="String(snapshot.chosenCollection === -1)"
      :label="t('StarGiftCollectionsAll')"
      @click="setCollection(-1)"
    )
    TogglePill.stargift-collection-chip(
      v-for="collection in snapshot.collections"
      :key="backend.model.gift.collectionId(collection)"
      variant="subtle"
      role="tab"
      :data-collection-id="backend.model.gift.collectionId(collection)"
      :active="snapshot.chosenCollection === backend.model.gift.collectionId(collection)"
      :class="{active: snapshot.chosenCollection === backend.model.gift.collectionId(collection)}"
      :aria-selected="String(snapshot.chosenCollection === backend.model.gift.collectionId(collection))"
      @click="setCollection(backend.model.gift.collectionId(collection))"
    )
      span.stargift-collection-icon(v-if="collection.icon" :data-collection-icon="collectionIcon(collection)" aria-hidden="true")
      span {{ collection.title }}
    TogglePill.stargift-collection-chip.stargift-collection-add(
      v-if="snapshot.canManageGifts"
      variant="subtle"
      :aria-label="t('StarGiftCollectionsAdd')"
      :label="'+ ' + t('StarGiftCollectionsAdd')"
      @click="props.onCreateCollection()"
    )
  .stargifts-profile-content
    .stargifts-profile-collection
      StateBlock.stargifts-profile-empty(v-if="snapshot.loading && !snapshot.items.length" kind="loading" :message="t('Loading')")
      StateBlock.stargifts-profile-empty(v-else-if="snapshot.error && !snapshot.items.length" kind="error" :message="t('Error.AnError')")
      StateBlock.stargifts-profile-empty(
        v-else-if="!snapshot.items.length && snapshot.chosenCollection !== -1 && snapshot.canManageGifts"
        kind="empty"
        :title="t('StarGiftCollectionsEmptyTitle')"
        :message="t('StarGiftCollectionsEmptySubtitle')"
      )
        Button(variant="primary" @click="props.onAddGifts()") {{ t('StarGiftCollectionsAddGifts') }}
      StateBlock.stargifts-profile-empty(v-else-if="!snapshot.items.length" kind="empty" :message="t('StarGiftCollectionsEmptyOther')")
      StarGiftsGrid(
        v-else=""
        :items="snapshot.items"
        :view="'profile'"
        :profile-peer-id="props.controller.peerId"
        :can-manage-gifts="snapshot.canManageGifts"
        :profile-collections="snapshot.collections"
        :gift-actions="props.controller.actions"
        :scroll-parent="props.controller.scrollParent || props.scrollParent"
        :on-click="props.onOpenGift"
      )
</template>

<style scoped>
.stargifts-profile-tab {
  background-color: var(--background-color);
  height: 100%;
}

.gift-notifications {
  margin: var(--ds-space-3) var(--ds-space-4);
}

.stargifts-profile-content {
  position: relative;
  overflow: clip;
  flex: 1 1 auto;
  display: grid;
}

.stargifts-profile-collection {
  min-height: 0;
  grid-area: 1 / 1;
}

.stargifts-profile-empty {
  height: 100%;
}

.stargift-collection-tabs {
  display: flex;
  flex: 0 0 auto;
  flex-wrap: wrap;
  gap: var(--ds-space-0-5);
  overflow: hidden;
  padding: var(--ds-space-1-5) var(--ds-space-4);
}

.stargift-collection-tabs::-webkit-scrollbar {
  display: none;
}

.stargift-collection-icon {
  display: inline-flex;
  width: var(--ds-space-6);
  height: var(--ds-space-6);
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.stargift-collection-add {
  margin-left: var(--ds-space-1);
  color: var(--primary-color);
}
</style>
