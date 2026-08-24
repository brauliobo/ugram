<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import createContextMenu from '@helpers/dom/createContextMenu';
import { getStickerSetInputById } from '@lib/appManagers/utils/stickers/getStickerSetInput';
import { getMiddleware } from '@helpers/middleware';
import LazyLoadQueue from '@components/lazyLoadQueue';
import showStickersPopup from '@components/popups/stickers';
import Sortable from '@helpers/dom/sortable';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import wrapSticker from '@components/wrappers/sticker';
import wrapStickerSetThumb from '@components/wrappers/stickerSetThumb';
import { createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter, createManagerAccess, subscribeToRootScopeEvent } from '@/vue/adapters';
import { applyStickerSetOrder, moveStickerSetToTop, removeStickerSet, STICKER_SUGGESTION_LABELS, updateStickersAndEmojiSettings, upsertStickerSet } from '@components/vueTabs/stickersAndEmojiModel';
const props = defineProps({
    tab: { type: Object, required: true }
});
const settingsAdapter = createAppSettingsAdapter();
const i18nAdapter = createI18nAdapter();
const managerAccess = createManagerAccess();
const stickersManager = managerAccess.get('appStickersManager');
const reactionsManager = managerAccess.get('appReactionsManager');
const emojiManager = managerAccess.get('appEmojiManager');
const lifecycle = createAdapterLifecycle();
const settings = shallowRef(settingsAdapter.getSnapshot());
const stickerSets = ref([]);
const languageVersion = ref(0);
const stickersLoadError = ref(false);
const quickReactionLoadError = ref(false);
const quickReactionHost = ref();
const suggestionRowHost = ref();
const stickerListHost = ref();
const stickerSetHosts = new Map();
const stickerSetMiddleware = new Map();
const quickReactionMiddleware = getMiddleware();
const contextMenuMiddleware = getMiddleware();
const sortableMiddleware = getMiddleware();
const lazyLoadQueue = new LazyLoadQueue();
let suggestionContextMenu;
settingsAdapter.subscribe(({ settings: nextSettings }) => {
    settings.value = nextSettings;
}, lifecycle);
i18nAdapter.subscribe(() => {
    languageVersion.value += 1;
}, lifecycle);
const isRTL = computed(() => {
    languageVersion.value;
    return i18nAdapter.getSnapshot().isRTL;
});
const suggestionLabel = computed(() => {
    languageVersion.value;
    return t(STICKER_SUGGESTION_LABELS[settings.value.stickers.suggest]);
});
function t(key, args) {
    languageVersion.value;
    return i18nAdapter.t(key, args);
}
function getChecked(event) {
    return event.currentTarget.checked;
}
function setSetting(path, value) {
    const nextSettings = updateStickersAndEmojiSettings(settings.value, path, value);
    settings.value = Object.assign(Object.assign({}, settings.value), { stickers: nextSettings.stickers, emoji: nextSettings.emoji });
    void settingsAdapter.setPath(path, value);
}
function setBooleanSetting(path, event) {
    setSetting(path, getChecked(event));
}
function setStickerSuggestion(value) {
    if (settings.value.stickers.suggest === value)
        return;
    setSetting(['stickers', 'suggest'], value);
}
function setStickerHost(id, element) {
    const key = String(id);
    if (element) {
        stickerSetHosts.set(key, element);
    }
    else {
        stickerSetHosts.delete(key);
    }
}
function cleanupStickerSetMedia(id) {
    var _a;
    const key = String(id);
    const host = stickerSetHosts.get(key);
    if (host) {
        lazyLoadQueue.delete({ div: host });
        host.replaceChildren();
    }
    (_a = stickerSetMiddleware.get(key)) === null || _a === void 0 ? void 0 : _a.destroy();
    stickerSetMiddleware.delete(key);
}
function renderStickerSetMedia(stickerSet) {
    return __awaiter(this, void 0, void 0, function* () {
        yield nextTick();
        if (lifecycle.disposed)
            return;
        const key = String(stickerSet.id);
        const host = stickerSetHosts.get(key);
        if (!host)
            return;
        cleanupStickerSetMedia(stickerSet.id);
        const middleware = getMiddleware();
        stickerSetMiddleware.set(key, middleware);
        void wrapStickerSetThumb({
            set: stickerSet,
            container: host,
            group: 'GENERAL-SETTINGS',
            lazyLoadQueue,
            width: 36,
            height: 36,
            autoplay: true,
            middleware: middleware.get()
        });
    });
}
function renderStickerSetMediaForCurrentList() {
    return __awaiter(this, void 0, void 0, function* () {
        yield nextTick();
        if (lifecycle.disposed)
            return;
        const ids = new Set(stickerSets.value.map((stickerSet) => String(stickerSet.id)));
        [...stickerSetMiddleware.keys()]
            .filter((id) => !ids.has(id))
            .forEach((id) => cleanupStickerSetMedia(id));
        stickerSets.value.forEach((stickerSet) => {
            void renderStickerSetMedia(stickerSet);
        });
    });
}
function renderQuickReaction(reaction) {
    return __awaiter(this, void 0, void 0, function* () {
        if (!quickReactionHost.value)
            return;
        quickReactionMiddleware.clean();
        quickReactionHost.value.replaceChildren();
        try {
            const doc = reaction._ === 'availableReaction' ?
                reaction.static_icon :
                yield emojiManager.getCustomEmojiDocument(reaction.document_id);
            if (!doc || lifecycle.disposed || !quickReactionHost.value)
                return;
            yield wrapSticker({
                doc,
                div: quickReactionHost.value,
                width: 32,
                height: 32,
                static: true,
                withThumb: false,
                group: 'none',
                middleware: quickReactionMiddleware.get()
            });
        }
        catch (_a) {
            if (!lifecycle.disposed)
                quickReactionLoadError.value = true;
        }
    });
}
function loadQuickReaction() {
    return __awaiter(this, void 0, void 0, function* () {
        quickReactionLoadError.value = false;
        try {
            const reaction = yield reactionsManager.getQuickReaction();
            if (lifecycle.disposed)
                return;
            yield renderQuickReaction(reaction);
        }
        catch (_a) {
            if (!lifecycle.disposed)
                quickReactionLoadError.value = true;
        }
    });
}
function mergeInitialStickerSets(nextSets) {
    const current = stickerSets.value;
    if (!current.length) {
        stickerSets.value = nextSets.slice();
        return;
    }
    const byId = new Map(nextSets.map((stickerSet) => [String(stickerSet.id), stickerSet]));
    const currentIds = new Set(current.map((stickerSet) => String(stickerSet.id)));
    const updatedCurrent = current.map((stickerSet) => byId.get(String(stickerSet.id)) || stickerSet);
    const missing = nextSets.filter((stickerSet) => !currentIds.has(String(stickerSet.id)));
    stickerSets.value = [...updatedCurrent, ...missing];
}
function loadStickerSets() {
    return __awaiter(this, void 0, void 0, function* () {
        stickersLoadError.value = false;
        try {
            const allStickers = yield stickersManager.getAllStickers();
            if (lifecycle.disposed || allStickers._ !== 'messages.allStickers')
                return;
            mergeInitialStickerSets(allStickers.sets);
        }
        catch (_a) {
            if (!lifecycle.disposed)
                stickersLoadError.value = true;
        }
    });
}
function openStickerSet(stickerSet) {
    showStickersPopup(getStickerSetInputById(stickerSet));
}
function getOrderFromDOM() {
    var _a;
    return Array.from(((_a = stickerListHost.value) === null || _a === void 0 ? void 0 : _a.children) || [])
        .map((element) => element.dataset.id)
        .filter((id) => !!id);
}
function reorderStickerSets() {
    const order = getOrderFromDOM();
    stickerSets.value = applyStickerSetOrder(stickerSets.value, order);
    void stickersManager.reorderStickerSets(order);
}
subscribeToRootScopeEvent('quick_reaction', () => {
    void loadQuickReaction();
}, lifecycle);
subscribeToRootScopeEvent('stickers_installed', (stickerSet) => {
    stickerSets.value = upsertStickerSet(stickerSets.value, stickerSet, true);
}, lifecycle);
subscribeToRootScopeEvent('stickers_deleted', (stickerSet) => {
    stickerSets.value = removeStickerSet(stickerSets.value, stickerSet.id);
}, lifecycle);
subscribeToRootScopeEvent('stickers_order', ({ type, order }) => {
    if (type !== 'stickers')
        return;
    stickerSets.value = applyStickerSetOrder(stickerSets.value, order);
}, lifecycle);
subscribeToRootScopeEvent('stickers_top', (id) => {
    stickerSets.value = moveStickerSetToTop(stickerSets.value, id);
}, lifecycle);
watch(stickerSets, () => {
    void renderStickerSetMediaForCurrentList();
}, { flush: 'post' });
onMounted(() => {
    const suggestionRow = suggestionRowHost.value;
    if (suggestionRow) {
        suggestionContextMenu = createContextMenu({
            buttons: [{
                    icon: 'stickers_face',
                    text: 'SuggestStickersAll',
                    onClick: () => setStickerSuggestion('all')
                }, {
                    icon: 'newprivate',
                    text: 'SuggestStickersInstalled',
                    onClick: () => setStickerSuggestion('installed')
                }, {
                    icon: 'stop',
                    text: 'SuggestStickersNone',
                    onClick: () => setStickerSuggestion('none')
                }],
            listenTo: suggestionRow,
            middleware: contextMenuMiddleware.get(),
            listenForClick: true
        });
    }
    if (stickerListHost.value) {
        new Sortable({
            list: stickerListHost.value,
            middleware: sortableMiddleware.get(),
            onSort: reorderStickerSets
        });
    }
    void loadQuickReaction();
    void loadStickerSets();
});
onBeforeUnmount(() => {
    lifecycle.dispose();
    suggestionContextMenu === null || suggestionContextMenu === void 0 ? void 0 : suggestionContextMenu.destroy();
    contextMenuMiddleware.destroy();
    sortableMiddleware.destroy();
    lazyLoadQueue.clear();
    stickerSetMiddleware.forEach((middleware) => middleware.destroy());
    stickerSetMiddleware.clear();
    quickReactionMiddleware.destroy();
    stickerSetHosts.clear();
});</script>

<template lang="pug">
div.stickers-emoji-settings(data-testid="stickers-emoji-settings" :dir="isRTL ? 'rtl' : 'ltr'" :data-stickers-load-error="stickersLoadError ? 'true' : 'false'" :data-quick-reaction-load-error="quickReactionLoadError ? 'true' : 'false'")
  .sidebar-left-section-container(data-testid="stickers-options-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          button.row.row-with-icon.no-subtitle.row-clickable.hover-effect.row-with-padding(type="button" data-testid="stickers-quick-reaction" @click="props.tab.openQuickReaction")
            .row-title-row.row-row
              .row-title {{ t('DoubleTapSetting') }}
            .row-media.row-media-small(data-testid="stickers-quick-reaction-media" ref="quickReactionHost")
            span.row-icon.tgico.stickers_face(aria-hidden="true")
          button.row.row-with-icon.no-subtitle.row-clickable.hover-effect(type="button" data-testid="stickers-suggestion" ref="suggestionRowHost")
            .row-title-row.row-row
              .row-title {{ t('Stickers.SuggestStickers') }}
              .row-title.row-title-right.row-title-right-secondary {{ suggestionLabel }}
            span.row-icon.tgico.lamp(aria-hidden="true")
          label.row.row-with-icon.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('InstalledStickers.LoopAnimated') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="stickers-loop" :checked="settings.stickers.loop" :aria-label="t('InstalledStickers.LoopAnimated')" @change="setBooleanSetting(['stickers', 'loop'], $event)")
                  .checkbox-toggle
                    .checkbox-toggle-circle
            span.row-icon.tgico.flip(aria-hidden="true")
    .sidebar-left-section-caption {{ t('LoopAnimatedStickersInfo') }}

  .sidebar-left-section-container(data-testid="stickers-emoji-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Emoji') }}
          label.row.row-with-icon.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('GeneralSettings.EmojiPrediction') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="stickers-emoji-prediction" :checked="settings.emoji.suggest" :aria-label="t('GeneralSettings.EmojiPrediction')" @change="setBooleanSetting(['emoji', 'suggest'], $event)")
                  .checkbox-toggle
                    .checkbox-toggle-circle
            span.row-icon.tgico.lamp(aria-hidden="true")
          label.row.row-with-icon.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('GeneralSettings.BigEmoji') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="stickers-big-emoji" :checked="settings.emoji.big" :aria-label="t('GeneralSettings.BigEmoji')" @change="setBooleanSetting(['emoji', 'big'], $event)")
                  .checkbox-toggle
                    .checkbox-toggle-circle
            span.row-icon.tgico.smile(aria-hidden="true")

  .sidebar-left-section-container(data-testid="stickers-dynamic-order-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('DynamicPackOrder') }}
          label.row.row-with-icon.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('DynamicPackOrder') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="stickers-dynamic-pack-order" :checked="settings.stickers.dynamicPackOrder" :aria-label="t('DynamicPackOrder')" @change="setBooleanSetting(['stickers', 'dynamicPackOrder'], $event)")
                  .checkbox-toggle
                    .checkbox-toggle-circle
            span.row-icon.tgico.replace(aria-hidden="true")
    .sidebar-left-section-caption {{ t('DynamicPackOrderInfo') }}

  .sidebar-left-section-container(data-testid="stickers-installed-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Telegram.InstalledStickerPacksController') }}
          div.stickers-installed-list(data-testid="stickers-installed-list" ref="stickerListHost")
            button.row.row-with-padding.no-subtitle.row-clickable.hover-effect(
              v-for="stickerSet in stickerSets"
              :key="String(stickerSet.id)"
              type="button"
              :data-id="String(stickerSet.id)"
              :data-testid="'stickers-installed-set-' + String(stickerSet.id)"
              @click="openStickerSet(stickerSet)"
            )
              .row-title-row.row-row
                .row-title(v-html="wrapEmojiText(stickerSet.title)")
              .row-subtitle-row.row-row
                .row-subtitle {{ t('Stickers', [stickerSet.count]) }}
              .row-media.row-media-small(:ref="element => setStickerHost(stickerSet.id, element)")
    .sidebar-left-section-caption {{ t('StickersBotInfo') }}
</template>
