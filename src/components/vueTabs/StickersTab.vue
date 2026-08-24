<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { createAdapterLifecycle, createI18nAdapter, createManagerAccess } from '@/vue/adapters';
import { getStickerSetInputById } from '@lib/appManagers/utils/stickers/getStickerSetInput';
import { filterStickerSets, getStickerSetButtonState } from '@components/vueTabs/stickersModel';
const props = defineProps({
    tab: { type: Object, required: true },
    managers: { type: Object, required: false },
    navigation: { type: Object, required: false },
    renderSticker: { type: Function, required: false }
});
const manager = props.managers || createManagerAccess().get('appStickersManager');
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const query = ref('');
const sets = ref([]);
const documents = reactive({});
const installed = reactive({});
const stickerHosts = new Map();
let disposed = false;
let renderSticker = props.renderSticker;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function setKey(set) {
    return String(set.id);
}
function setStickerHost(key, index, element) {
    if (!(element instanceof HTMLElement))
        return;
    const hosts = stickerHosts.get(key) || [];
    hosts[index] = element;
    stickerHosts.set(key, hosts);
    renderSetDocuments(key);
}
function getRenderer() {
    return __awaiter(this, void 0, void 0, function* () {
        if (renderSticker)
            return renderSticker;
        const [{ default: LazyLoadQueue }, { default: wrapSticker }] = yield Promise.all([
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
    });
}
function renderSetDocuments(key) {
    const docs = documents[key];
    const hosts = stickerHosts.get(key);
    if (!docs || !hosts)
        return;
    void getRenderer().then((renderer) => {
        if (disposed)
            return;
        docs.slice(0, hosts.length).forEach((document, index) => {
            const host = hosts[index];
            if (host && !host.childNodes.length)
                void renderer(document, host);
        });
    });
}
function loadSetDocuments(set) {
    return __awaiter(this, void 0, void 0, function* () {
        const full = yield manager.getStickerSet(getStickerSetInputById(set));
        if (disposed)
            return;
        const key = setKey(set);
        documents[key] = full.documents.filter((document) => document._ === 'document');
        installed[key] = !!full.set.installed_date;
        renderSetDocuments(key);
    });
}
function loadSets() {
    return __awaiter(this, arguments, void 0, function* (nextQuery = query.value) {
        query.value = nextQuery;
        const coveredSets = nextQuery ?
            yield manager.searchStickerSets(nextQuery, false) :
            yield manager.getFeaturedStickers();
        if (disposed || query.value !== nextQuery)
            return;
        sets.value = filterStickerSets(coveredSets, nextQuery);
        sets.value.forEach((set) => {
            const key = setKey(set);
            installed[key] = !!set.installed_date;
            void loadSetDocuments(set).catch((error) => console.error('load sticker set error', error));
        });
    });
}
function stickerCount(set) {
    return Math.min(5, set.count);
}
function buttonLabel(set) {
    return installed[setKey(set)] ? 'Stickers.SearchAdded' : getStickerSetButtonState(set).label;
}
function installSet(set) {
    return __awaiter(this, void 0, void 0, function* () {
        const full = yield manager.getStickerSet(getStickerSetInputById(set));
        const changed = yield manager.toggleStickerSet(full.set);
        if (changed)
            installed[setKey(set)] = !!full.set.installed_date;
    });
}
function openSet(set) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        if ((_a = props.navigation) === null || _a === void 0 ? void 0 : _a.openSet) {
            yield props.navigation.openSet(set);
            return;
        }
        const { default: showStickersPopup } = yield import('@components/popups/stickers');
        showStickersPopup(getStickerSetInputById(set));
    });
}
function onStickerClick(document, event) {
    return __awaiter(this, void 0, void 0, function* () {
        if (!props.navigation)
            return;
        const target = event.currentTarget;
        const sent = yield props.navigation.sendDocument(document, target);
        const closeAfterSend = typeof props.navigation.closeAfterSend === 'function' ?
            yield props.navigation.closeAfterSend() :
            props.navigation.closeAfterSend;
        if (sent && closeAfterSend)
            yield props.navigation.closeSidebar();
    });
}
onMounted(() => {
    var _a;
    props.tab.container.id = 'stickers-container';
    props.tab.container.classList.add('chatlist-container');
    void ((_a = props.navigation) === null || _a === void 0 ? void 0 : _a.ensureSidebarOpen());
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
});</script>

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
