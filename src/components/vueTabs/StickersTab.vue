<script setup lang="ts">
import {onBeforeUnmount, onMounted, reactive, ref, type ComponentPublicInstance} from 'vue';
import type {StickerSet, StickerSetCovered} from '@layer';
import type {MyDocument} from '@appManagers/appDocsManager';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import {getStickerSetInputById} from '@lib/appManagers/utils/stickers/getStickerSetInput';
import {
  filterStickerSets,
  getStickerSetButtonState,
  type StickersManagers,
  type StickersNavigation,
  type StickersRenderSticker,
  type StickersTabBridge
} from '@components/vueTabs/stickersModel';

const props = defineProps<{
  tab: StickersTabBridge,
  managers?: StickersManagers,
  navigation?: StickersNavigation,
  renderSticker?: StickersRenderSticker
}>();

const manager = props.managers || createManagerAccess().get('appStickersManager');
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const query = ref('');
const sets = ref<StickerSet.stickerSet[]>([]);
const documents = reactive<Record<string, MyDocument[]>>({});
const installed = reactive<Record<string, boolean>>({});
const stickerHosts = new Map<string, HTMLElement[]>();
let disposed = false;
let renderSticker = props.renderSticker;

function t(key: Parameters<typeof i18nAdapter.t>[0]) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function setKey(set: StickerSet.stickerSet) {
  return String(set.id);
}

function setStickerHost(key: string, index: number, element: Element | ComponentPublicInstance | null) {
  if(!(element instanceof HTMLElement)) return;
  const hosts = stickerHosts.get(key) || [];
  hosts[index] = element;
  stickerHosts.set(key, hosts);
  renderSetDocuments(key);
}

async function getRenderer() {
  if(renderSticker) return renderSticker;

  const [{default: LazyLoadQueue}, {default: wrapSticker}] = await Promise.all([
    import('@components/lazyLoadQueue'),
    import('@components/wrappers/sticker')
  ]);
  const lazyLoadQueue = new LazyLoadQueue();
  renderSticker = (document, element) => {
    wrapSticker({
      doc: document,
      div: element,
      lazyLoadQueue,
      group: 'STICKERS-SEARCH',
      play: true,
      loop: true,
      width: 68,
      height: 68,
      withLock: true
    });
  };
  return renderSticker;
}

function renderSetDocuments(key: string) {
  const docs = documents[key];
  const hosts = stickerHosts.get(key);
  if(!docs || !hosts) return;

  void getRenderer().then((renderer) => {
    if(disposed) return;
    docs.slice(0, hosts.length).forEach((document, index) => {
      const host = hosts[index];
      if(host && !host.childNodes.length) void renderer(document, host);
    });
  });
}

async function loadSetDocuments(set: StickerSet.stickerSet) {
  const full = await manager.getStickerSet(getStickerSetInputById(set));
  if(disposed) return;

  const key = setKey(set);
  documents[key] = full.documents.filter((document) => document._ === 'document') as MyDocument[];
  installed[key] = !!full.set.installed_date;
  renderSetDocuments(key);
}

async function loadSets(nextQuery = query.value) {
  query.value = nextQuery;
  const coveredSets: StickerSetCovered[] = nextQuery ?
    await manager.searchStickerSets(nextQuery, false) :
    await manager.getFeaturedStickers();
  if(disposed || query.value !== nextQuery) return;

  sets.value = filterStickerSets(coveredSets, nextQuery);
  sets.value.forEach((set) => {
    const key = setKey(set);
    installed[key] = !!set.installed_date;
    void loadSetDocuments(set).catch((error) => console.error('load sticker set error', error));
  });
}

function stickerCount(set: StickerSet.stickerSet) {
  return Math.min(5, set.count);
}

function buttonLabel(set: StickerSet.stickerSet) {
  return installed[setKey(set)] ? 'Stickers.SearchAdded' : getStickerSetButtonState(set).label;
}

async function installSet(set: StickerSet.stickerSet) {
  const full = await manager.getStickerSet(getStickerSetInputById(set));
  const changed = await manager.toggleStickerSet(full.set);
  if(changed) installed[setKey(set)] = !!full.set.installed_date;
}

async function openSet(set: StickerSet.stickerSet) {
  if(props.navigation?.openSet) {
    await props.navigation.openSet(set);
    return;
  }

  const {default: showStickersPopup} = await import('@components/popups/stickers');
  showStickersPopup(getStickerSetInputById(set));
}

async function onStickerClick(document: DocId, event: MouseEvent) {
  if(!props.navigation) return;
  const target = event.currentTarget as HTMLElement;
  const sent = await props.navigation.sendDocument(document, target);
  const closeAfterSend = typeof props.navigation.closeAfterSend === 'function' ?
    await props.navigation.closeAfterSend() :
    props.navigation.closeAfterSend;
  if(sent && closeAfterSend) await props.navigation.closeSidebar();
}

onMounted(() => {
  props.tab.container.id = 'stickers-container';
  props.tab.container.classList.add('chatlist-container');
  void props.navigation?.ensureSidebarOpen();
  void loadSets().catch((error) => console.error('load stickers error', error));
});

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

onBeforeUnmount(() => {
  disposed = true;
  sets.value = [];
  stickerHosts.clear();
  props.tab.container.classList.remove('chatlist-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.stickers-tab(data-testid="stickers-tab")
  .input-wrapper.stickers-search
    .input-field
      input.input-field-input(
        id="stickers-search"
        type="search"
        data-testid="stickers-search"
        v-model="query"
        @input="loadSets(query)"
      )
      .input-field-border
      label(for="stickers-search") {{ t('Search') }}
  .sticker-sets(data-testid="sticker-sets")
    .sticker-set(v-for="set in sets" :key="setKey(set)" :data-sticker-set="setKey(set)" @click="openSet(set)")
      .sticker-set-header
        .sticker-set-details
          .sticker-set-name {{ set.title }}
          .sticker-set-count {{ set.count }}
        button.btn-primary.btn-color-primary.sticker-set-button(
          type="button"
          :class="{gray: installed[setKey(set)]}"
          :data-testid="`sticker-set-install-${setKey(set)}`"
          @click.stop="installSet(set)"
        ) {{ buttonLabel(set) }}
      .sticker-set-stickers
        .sticker-set-sticker(
          v-for="index in stickerCount(set)"
          :key="index"
          :ref="(element) => setStickerHost(setKey(set), index - 1, element)"
          :data-testid="`sticker-${setKey(set)}-${index}`"
          @click.stop="documents[setKey(set)]?.[index - 1] && onStickerClick(documents[setKey(set)][index - 1].id, $event)"
        )
</template>
