<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { getStickerSetInputByStickerSet } from '@lib/appManagers/utils/stickers/getStickerSetInput';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import { getIconContent } from '@components/icon';
import { createAdapterLifecycle, createI18nAdapter, createManagerAccess } from '@/vue/adapters';
import { createGroupStickersController, isGroupStickerSetCurrent } from '@components/vueTabs/groupStickersModel';
import styles from '@components/sidebarRight/tabs/groupStickers.module.scss';
import radioStyles from '@components/staticRadio.module.scss';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    managers: { type: Object, required: false },
    eventSource: { type: Object, required: false },
    renderThumb: { type: Function, required: false },
    openSetAction: { type: Function, required: false },
    showToastAction: { type: Function, required: false },
    showLevelToastAction: { type: Function, required: false },
    openStickersBotAction: { type: Function, required: false }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = props.managers ? undefined : createManagerAccess(props.tab.managers);
const managers = props.managers || {
    appChatsManager: managerAccess.get('appChatsManager'),
    appProfileManager: managerAccess.get('appProfileManager'),
    appStickersManager: managerAccess.get('appStickersManager'),
    getAppConfig: () => import('@lib/apiManagerProxy').then(({ default: apiManagerProxy }) => apiManagerProxy.getAppConfig())
};
const state = shallowRef({
    status: 'loading',
    isLoading: true,
    sets: [],
    appConfig: {},
    query: '',
    searching: false,
    searchFinished: false
});
const languageVersion = ref(0);
const isEmoji = !!props.payload.isEmoji;
const createInfoHost = ref();
const thumbHosts = new Map();
const thumbHostKeys = new WeakMap();
const renderingThumbHosts = new WeakSet();
let thumbQueue;
let thumbRenderer;
let disposed = false;
function t(key, args) {
    languageVersion.value;
    return i18nAdapter.t(key, args);
}
function setKey(set) {
    return String(set.id);
}
const controller = createGroupStickersController({
    payload: props.payload,
    managers,
    eventSource: props.eventSource,
    onError: (error) => {
        if (!disposed)
            console.error('group stickers error', error);
    }
});
const unsubscribe = controller.subscribe((nextState) => {
    state.value = nextState;
});
const searchCaption = computed(() => isEmoji ? 'GroupEmojiPack.LinkInfo' : 'GroupStickers.LinkInfo');
const searchPlaceholder = computed(() => isEmoji ? 'GroupEmojiPack.LinkPlaceholder' : 'GroupStickers.LinkPlaceholder');
const notFoundCaption = computed(() => isEmoji ? 'AddEmojiNotFound' : 'GroupStickers.NotFound');
const displayedSet = computed(() => state.value.searching || state.value.searchFinished ? state.value.foundSet : state.value.currentSet);
const requiredLevel = computed(() => { var _a; return (_a = state.value.appConfig.group_emoji_stickers_level_min) !== null && _a !== void 0 ? _a : 0; });
function getThumbRenderer() {
    return __awaiter(this, void 0, void 0, function* () {
        if (props.renderThumb)
            return props.renderThumb;
        if (thumbRenderer)
            return thumbRenderer;
        const [{ default: LazyLoadQueue }, { default: wrapStickerSetThumb }] = yield Promise.all([
            import('@components/lazyLoadQueue'),
            import('@components/wrappers/stickerSetThumb')
        ]);
        if (disposed)
            return;
        thumbQueue = new LazyLoadQueue();
        thumbRenderer = (set, host) => {
            wrapStickerSetThumb({
                set,
                container: host,
                group: 'GENERAL-SETTINGS',
                lazyLoadQueue: thumbQueue,
                width: 36,
                height: 36,
                autoplay: true,
                middleware: props.tab.middleware
            });
        };
        return thumbRenderer;
    });
}
function setThumbHost(set, element) {
    if (!set)
        return;
    const key = setKey(set);
    if (!(element instanceof HTMLElement)) {
        const host = thumbHosts.get(key);
        if (host)
            thumbHostKeys.delete(host);
        thumbHosts.delete(key);
        return;
    }
    if (thumbHostKeys.get(element) === key && (element.childNodes.length || renderingThumbHosts.has(element)))
        return;
    element.replaceChildren();
    thumbHostKeys.set(element, key);
    thumbHosts.set(key, element);
    renderingThumbHosts.add(element);
    void getThumbRenderer().then((renderer) => {
        if (!renderer || disposed || !thumbHosts.has(key))
            return;
        renderer(set, element);
    }).finally(() => renderingThumbHosts.delete(element));
}
function openSet(set) {
    return __awaiter(this, void 0, void 0, function* () {
        if (props.openSetAction) {
            yield props.openSetAction(set, isEmoji);
            return;
        }
        const { default: showStickersPopup } = yield import('@components/popups/stickers');
        if (disposed)
            return;
        showStickersPopup(getStickerSetInputByStickerSet(set), isEmoji);
    });
}
function openStickersBot() {
    return __awaiter(this, void 0, void 0, function* () {
        if (props.openStickersBotAction) {
            yield props.openStickersBotAction();
            return;
        }
        const { default: appImManager } = yield import('@lib/appImManager');
        if (disposed)
            return;
        appImManager.openUsername({ userName: 'stickers' });
    });
}
function renderCreateInfo() {
    return __awaiter(this, void 0, void 0, function* () {
        const [{ default: anchorCallback }, { default: I18n }] = yield Promise.all([
            import('@helpers/dom/anchorCallback'),
            import('@lib/langPack')
        ]);
        if (disposed || !createInfoHost.value)
            return;
        const anchor = anchorCallback(() => void openStickersBot());
        createInfoHost.value.replaceChildren(I18n.i18n(isEmoji ? 'GroupEmojiPack.CreateInfo' : 'GroupStickers.CreateInfo', [anchor]));
    });
}
function showLevelToast() {
    return __awaiter(this, void 0, void 0, function* () {
        if (props.showLevelToastAction) {
            yield props.showLevelToastAction(requiredLevel.value);
            return;
        }
        const [{ default: anchorCallback }, { hideToast, toastNew }, { default: openBoosts }] = yield Promise.all([
            import('@helpers/dom/anchorCallback'),
            import('@components/toast'),
            import('@components/openBoosts')
        ]);
        if (disposed)
            return;
        toastNew({
            langPackKey: 'GroupEmojiPack.LevelMin',
            langPackArguments: [
                requiredLevel.value,
                anchorCallback(() => {
                    hideToast();
                    openBoosts({
                        peerId: props.payload.chatId.toPeerId(true),
                        slider: props.tab.slider,
                        reason: {
                            titleLangKey: 'GroupEmojiPack.BoostTitle',
                            descriptionLangKey: 'GroupEmojiPack.BoostDescription',
                            descriptionArgs: [requiredLevel.value]
                        }
                    });
                })
            ]
        });
    });
}
function showToast(langPackKey) {
    return __awaiter(this, void 0, void 0, function* () {
        if (props.showToastAction) {
            yield props.showToastAction(langPackKey);
            return;
        }
        const { toastNew } = yield import('@components/toast');
        if (!disposed)
            toastNew({ langPackKey });
    });
}
function applySet(set) {
    return __awaiter(this, void 0, void 0, function* () {
        const result = yield controller.applySet(set);
        if (result === 'level-required') {
            yield showLevelToast();
        }
        else if (result === 'failed') {
            yield showToast('Error.AnError');
        }
        else if (result === 'applied') {
            yield showToast(set ? (isEmoji ? 'GroupEmojiPack.Updated' : 'GroupStickers.Updated') : (isEmoji ? 'GroupEmojiPack.Removed' : 'GroupStickers.Removed'));
        }
    });
}
function onQuery(event) {
    controller.setQuery(event.currentTarget.value);
}
function onOwnSetKeydown(set, event) {
    if (event.key !== 'Enter' && event.key !== ' ')
        return;
    event.preventDefault();
    if (!isGroupStickerSetCurrent(state.value.currentSet, set))
        void applySet(set);
}
function isCurrent(set) {
    return isGroupStickerSetCurrent(state.value.currentSet, set);
}
function currentActionLabel(set) {
    return isCurrent(set) ? t(isEmoji ? 'GroupEmojiPack.Remove' : 'GroupStickers.Remove') : t('Stickers.SearchAdd');
}
i18nAdapter.subscribe(() => {
    languageVersion.value++;
    void renderCreateInfo();
}, lifecycle);
onMounted(() => {
    props.tab.container.classList.add('group-stickers-container');
    void renderCreateInfo();
    void controller.load();
});
onBeforeUnmount(() => {
    disposed = true;
    unsubscribe();
    controller.dispose();
    thumbQueue === null || thumbQueue === void 0 ? void 0 : thumbQueue.clear();
    thumbHosts.clear();
    props.tab.container.classList.remove('group-stickers-container');
    lifecycle.dispose();
});</script>

<template lang="pug">
div.group-stickers-tab(
  data-testid="group-stickers-tab"
  :data-mode="isEmoji ? 'emoji' : 'stickers'"
  :data-ready="state.status === 'ready' ? 'true' : 'false'"
  :data-error="state.status === 'error' ? 'true' : 'false'"
)
  .group-stickers-loading(v-if="state.status === 'loading'" role="status" data-testid="group-stickers-loading") {{ t('Loading') }}
  template(v-else-if="state.status === 'ready'")
    .sidebar-left-section-container(data-group-stickers-section="search")
      .sidebar-left-section
        .sidebar-left-section-content
          .input-wrapper
            .input-field
              input.input-field-input(
                id="group-stickers-search"
                type="text"
                :value="state.query"
                :placeholder="t(searchPlaceholder)"
                autocapitalize="none"
                autocorrect="off"
                spellcheck="false"
                data-testid="group-stickers-search"
                @input="onQuery"
              )
              .input-field-border
          .group-stickers-search-loading(v-if="state.searching" role="status" aria-live="polite" :aria-label="t('Loading')") {{ t('Loading') }}
          template(v-if="displayedSet")
            .row.row-clickable.hover-effect.no-subtitle(
              :class="styles.setRow"
              :data-sticker-set="setKey(displayedSet)"
              data-testid="group-stickers-search-result"
              @click="openSet(displayedSet)"
            )
              .row-title-row.row-row
                .row-title(v-html="wrapEmojiText(displayedSet.title)")
              .row-subtitle-row.row-row
                .row-subtitle {{ t(isEmoji ? 'EmojiCount' : 'Stickers', [displayedSet.count]) }}
              .row-right(:class="styles.setAction")
                button.btn-icon.danger(
                  v-if="isCurrent(displayedSet)"
                  type="button"
                  :aria-label="currentActionLabel(displayedSet)"
                  data-testid="group-stickers-remove"
                  @click.stop="applySet()"
                )
                  span.tgico.tgico-delete {{ getIconContent('delete') }}
                button.btn-primary.btn-color-primary.btn-control-small(
                  v-else
                  type="button"
                  data-testid="group-stickers-apply-search"
                  @click.stop="applySet(displayedSet)"
                ) {{ t('Stickers.SearchAdd') }}
              .row-media(:ref="(element) => setThumbHost(displayedSet, element)" :data-testid="`group-stickers-thumb-${setKey(displayedSet)}`")
          .group-stickers-search-empty(v-if="state.searchFinished && !state.foundSet" role="status" aria-live="polite" data-testid="group-stickers-not-found") {{ t(notFoundCaption) }}
        .sidebar-left-section-caption {{ t(searchCaption) }}
    .sidebar-left-section-container(data-group-stickers-section="own")
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-section-name {{ t(isEmoji ? 'GroupEmojiPack.MyPacks' : 'GroupStickers.MySets') }}
          .row.row-clickable.hover-effect.no-subtitle.row-with-padding(
            v-for="set in state.sets"
            :key="setKey(set)"
            :data-sticker-set="setKey(set)"
            :data-testid="`group-stickers-own-${setKey(set)}`"
            role="button"
            tabindex="0"
            @click="!isCurrent(set) && applySet(set)"
            @keydown="onOwnSetKeydown(set, $event)"
          )
            .row-title-row.row-row
              .row-title(v-html="wrapEmojiText(set.title)")
            .row-subtitle-row.row-row
              .row-subtitle {{ t(isEmoji ? 'EmojiCount' : 'Stickers', [set.count]) }}
            .row-right(:class="styles.setAction")
              span(:class="[radioStyles.Radio, {[radioStyles.checked]: isCurrent(set)}]" aria-hidden="true")
            .row-media(:ref="(element) => setThumbHost(set, element)" :data-testid="`group-stickers-own-thumb-${setKey(set)}`")
        .sidebar-left-section-caption(ref="createInfoHost")
</template>
