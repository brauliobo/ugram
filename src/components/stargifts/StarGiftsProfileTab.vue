<script setup>
import {onBeforeUnmount, onMounted, onUpdated, ref, shallowRef} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import DsButton from '@/vue/common/DsButton.vue';
import DsStack from '@/vue/common/DsStack.vue';
import createContextMenu from '@helpers/dom/createContextMenu';
import {getMiddleware} from '@helpers/middleware';
import wrapSticker from '@components/wrappers/sticker';
import StarGiftsGrid from '@components/stargifts/StarGiftsGrid.vue';
import {ALL_COLLECTIONS_ID} from '@components/stargifts/profileStore';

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

function setCollection(id) {
  const current = snapshot.value.chosenCollection;
  if(id === current)
    return;
  const collections = snapshot.value.collections || [];
  const oldIndex = current === ALL_COLLECTIONS_ID ? -1 : collections.findIndex((item) => item.collection_id === current);
  const newIndex = id === ALL_COLLECTIONS_ID ? -1 : collections.findIndex((item) => item.collection_id === id);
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
  return collection.icon ? String(collection.collection_id) : '';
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
      activeCollection = (snapshot.value.collections || []).find((item) => item.collection_id === id);
    },
    buttons: [],
    filterButtons: async(buttons) => {
      return activeCollection ? props.onCollectionMenu(activeCollection) : buttons;
    }
  });
}

onMounted(() => {
  unsubscribe = props.controller.subscribe((next) => snapshot.value = next);
  void props.controller.actions.loadNext();
  attachCollectionMenu();
  renderCollectionIcons();
});

onUpdated(() => {
  attachCollectionMenu();
  renderCollectionIcons();
  const scrollable = props.controller.scrollParent || props.scrollParent;
  if(scrollDiff && scrollable) {
    scrollable.scrollTop += scrollDiff;
    scrollDiff = 0;
  }
});

onBeforeUnmount(() => {
  unsubscribe?.();
  collectionMenu?.destroy();
  collectionIconMiddleware.destroy();
  i18n.dispose?.();
});
</script>

<template lang="pug">
DsStack.stargifts-profile-tab(
  direction="column"
  gap="none"
  :class="{'has-collections': snapshot.hasCollections}"
  data-testid="stargifts-profile-tab"
)
  .stargift-collection-tabs(v-if="snapshot.hasCollections" ref="collectionsRef" role="tablist")
    button.stargift-collection-chip(
      type="button"
      :class="{active: snapshot.chosenCollection === -1}"
      data-collection-id="-1"
      role="tab"
      :aria-selected="snapshot.chosenCollection === -1"
      @click="setCollection(-1)"
    ) {{ t('StarGiftCollectionsAll') }}
    button.stargift-collection-chip(
      v-for="collection in snapshot.collections"
      :key="collection.collection_id"
      type="button"
      :class="{active: snapshot.chosenCollection === collection.collection_id}"
      :data-collection-id="collection.collection_id"
      role="tab"
      :aria-selected="snapshot.chosenCollection === collection.collection_id"
      @click="setCollection(collection.collection_id)"
    )
      span.stargift-collection-icon(v-if="collection.icon" :data-collection-icon="collectionIcon(collection)" aria-hidden="true")
      span {{ collection.title }}
    button.stargift-collection-chip.stargift-collection-add(
      v-if="snapshot.canManageGifts"
      type="button"
      :aria-label="t('StarGiftCollectionsAdd')"
      @click="props.onCreateCollection()"
    ) + {{ t('StarGiftCollectionsAdd') }}
  .stargifts-profile-content
    .stargifts-profile-collection
      DsStack.stargifts-profile-empty(v-if="snapshot.loading && !snapshot.items.length" align="center" justify="center" role="status") {{ t('Loading') }}
      DsStack.stargifts-profile-empty(v-else-if="snapshot.error && !snapshot.items.length" align="center" justify="center" role="alert") {{ t('Error.AnError') }}
      DsStack.stargifts-profile-empty(v-else-if="!snapshot.items.length && snapshot.chosenCollection !== -1 && snapshot.canManageGifts" direction="column" align="center" justify="center" gap="sm")
        strong.stargifts-profile-empty-title {{ t('StarGiftCollectionsEmptyTitle') }}
        span.stargifts-profile-empty-subtitle {{ t('StarGiftCollectionsEmptySubtitle') }}
        DsButton(variant="primary" @click="props.onAddGifts()") {{ t('StarGiftCollectionsAddGifts') }}
      DsStack.stargifts-profile-empty(v-else-if="!snapshot.items.length" align="center" justify="center")
        span.stargifts-profile-empty-subtitle {{ t('StarGiftCollectionsEmptyOther') }}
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
  width: 100%;
  text-align: center;
  padding-inline: var(--ds-space-4);
}

.stargifts-profile-empty-title {
  font-weight: var(--ds-weight-medium);
  font-size: var(--ds-text-2xl);
  line-height: var(--ds-leading-display);
}

.stargifts-profile-empty-subtitle {
  font-size: var(--ds-text-md);
  color: var(--secondary-text-color);
  margin-bottom: var(--ds-space-1);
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

.stargift-collection-chip {
  display: flex;
  align-items: center;
  gap: var(--ds-space-1);
  border: 0;
  border-radius: var(--ds-radius-pill);
  padding: var(--ds-space-1) var(--ds-space-3);
  color: var(--secondary-text-color);
  background: transparent;
  font: inherit;
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-normal);
  white-space: nowrap;
  cursor: pointer;
}

.stargift-collection-chip.active {
  color: var(--primary-text-color);
  background: var(--surface-color);
}

.stargift-collection-chip:hover {
  background: var(--light-filled-secondary-text-color);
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
