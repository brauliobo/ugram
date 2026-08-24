<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import type {ComponentPublicInstance} from 'vue';
import type {StickerSet} from '@layer';
import type {LangPackKey} from '@lib/langPack';
import type LazyLoadQueue from '@components/lazyLoadQueue';
import {getStickerSetInputByStickerSet} from '@lib/appManagers/utils/stickers/getStickerSetInput';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import {getIconContent} from '@components/icon';
import type {RootScopeEventSource} from '@/vue/adapters/rootScope';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import {
  createGroupStickersController,
  isGroupStickerSetCurrent,
  type GroupStickersController,
  type GroupStickersManagers,
  type GroupStickersPayload,
  type GroupStickersSnapshot,
  type GroupStickersTabBridge,
  type GroupStickersThumbRenderer
} from '@components/vueTabs/groupStickersModel';
import styles from '@components/sidebarRight/tabs/groupStickers.module.scss';
import radioStyles from '@components/staticRadio.module.scss';

const props = defineProps<{
  tab: GroupStickersTabBridge,
  payload: GroupStickersPayload,
  managers?: GroupStickersManagers,
  eventSource?: RootScopeEventSource,
  renderThumb?: GroupStickersThumbRenderer,
  openSetAction?: (set: StickerSet.stickerSet, isEmoji: boolean) => MaybePromise<void>,
  showToastAction?: (key: LangPackKey) => MaybePromise<void>,
  showLevelToastAction?: (requiredLevel: number) => MaybePromise<void>,
  openStickersBotAction?: () => MaybePromise<void>
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = props.managers ? undefined : createManagerAccess(props.tab.managers);
const managers = props.managers || {
  appChatsManager: managerAccess!.get('appChatsManager'),
  appProfileManager: managerAccess!.get('appProfileManager'),
  appStickersManager: managerAccess!.get('appStickersManager'),
  getAppConfig: () => import('@lib/apiManagerProxy').then(({default: apiManagerProxy}) => apiManagerProxy.getAppConfig())
};
const state = shallowRef<GroupStickersSnapshot>({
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
const createInfoHost = ref<HTMLDivElement>();
const thumbHosts = new Map<string, HTMLElement>();
const thumbHostKeys = new WeakMap<HTMLElement, string>();
const renderingThumbHosts = new WeakSet<HTMLElement>();
let thumbQueue: LazyLoadQueue | undefined;
let thumbRenderer: ((set: StickerSet.stickerSet, host: HTMLElement) => void) | undefined;
let disposed = false;

function t(key: Parameters<typeof i18nAdapter.t>[0], args?: Parameters<typeof i18nAdapter.t>[1]) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function setKey(set: StickerSet.stickerSet) {
  return String(set.id);
}

const controller: GroupStickersController = createGroupStickersController({
  payload: props.payload,
  managers,
  eventSource: props.eventSource,
  onError: (error) => {
    if(!disposed) console.error('group stickers error', error);
  }
});

const unsubscribe = controller.subscribe((nextState) => {
  state.value = nextState;
});

const searchCaption = computed(() => isEmoji ? 'GroupEmojiPack.LinkInfo' : 'GroupStickers.LinkInfo');
const searchPlaceholder = computed(() => isEmoji ? 'GroupEmojiPack.LinkPlaceholder' : 'GroupStickers.LinkPlaceholder');
const notFoundCaption = computed(() => isEmoji ? 'AddEmojiNotFound' : 'GroupStickers.NotFound');
const displayedSet = computed(() => state.value.searching || state.value.searchFinished ? state.value.foundSet : state.value.currentSet);
const requiredLevel = computed(() => state.value.appConfig.group_emoji_stickers_level_min ?? 0);

async function getThumbRenderer() {
  if(props.renderThumb) return props.renderThumb;
  if(thumbRenderer) return thumbRenderer;

  const [{default: LazyLoadQueue}, {default: wrapStickerSetThumb}] = await Promise.all([
    import('@components/lazyLoadQueue'),
    import('@components/wrappers/stickerSetThumb')
  ]);
  if(disposed) return;

  thumbQueue = new LazyLoadQueue();
  thumbRenderer = (set, host) => {
    wrapStickerSetThumb({
      set,
      container: host,
      group: 'GENERAL-SETTINGS',
      lazyLoadQueue: thumbQueue!,
      width: 36,
      height: 36,
      autoplay: true,
      middleware: props.tab.middleware
    });
  };
  return thumbRenderer;
}

function setThumbHost(set: StickerSet.stickerSet | undefined, element: Element | ComponentPublicInstance | null) {
  if(!set) return;

  const key = setKey(set);
  if(!(element instanceof HTMLElement)) {
    const host = thumbHosts.get(key);
    if(host) thumbHostKeys.delete(host);
    thumbHosts.delete(key);
    return;
  }

  if(thumbHostKeys.get(element) === key && (element.childNodes.length || renderingThumbHosts.has(element))) return;
  element.replaceChildren();
  thumbHostKeys.set(element, key);
  thumbHosts.set(key, element);
  renderingThumbHosts.add(element);
  void getThumbRenderer().then((renderer) => {
    if(!renderer || disposed || !thumbHosts.has(key)) return;
    renderer(set, element);
  }).finally(() => renderingThumbHosts.delete(element));
}

async function openSet(set: StickerSet.stickerSet) {
  if(props.openSetAction) {
    await props.openSetAction(set, isEmoji);
    return;
  }

  const {default: showStickersPopup} = await import('@components/popups/stickers');
  if(disposed) return;

  showStickersPopup(getStickerSetInputByStickerSet(set), isEmoji);
}

async function openStickersBot() {
  if(props.openStickersBotAction) {
    await props.openStickersBotAction();
    return;
  }

  const {default: appImManager} = await import('@lib/appImManager');
  if(disposed) return;

  appImManager.openUsername({userName: 'stickers'});
}

async function renderCreateInfo() {
  const [{default: anchorCallback}, {default: I18n}] = await Promise.all([
    import('@helpers/dom/anchorCallback'),
    import('@lib/langPack')
  ]);
  if(disposed || !createInfoHost.value) return;

  const anchor = anchorCallback(() => void openStickersBot());
  createInfoHost.value.replaceChildren(I18n.i18n(isEmoji ? 'GroupEmojiPack.CreateInfo' : 'GroupStickers.CreateInfo', [anchor]));
}

async function showLevelToast() {
  if(props.showLevelToastAction) {
    await props.showLevelToastAction(requiredLevel.value);
    return;
  }

  const [{default: anchorCallback}, {hideToast, toastNew}, {default: openBoosts}] = await Promise.all([
    import('@helpers/dom/anchorCallback'),
    import('@components/toast'),
    import('@components/openBoosts')
  ]);
  if(disposed) return;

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
}

async function showToast(langPackKey: Parameters<typeof i18nAdapter.t>[0]) {
  if(props.showToastAction) {
    await props.showToastAction(langPackKey);
    return;
  }

  const {toastNew} = await import('@components/toast');
  if(!disposed) toastNew({langPackKey});
}

async function applySet(set?: StickerSet.stickerSet) {
  const result = await controller.applySet(set);
  if(result === 'level-required') {
    await showLevelToast();
  } else if(result === 'failed') {
    await showToast('Error.AnError');
  } else if(result === 'applied') {
    await showToast(set ? (isEmoji ? 'GroupEmojiPack.Updated' : 'GroupStickers.Updated') : (isEmoji ? 'GroupEmojiPack.Removed' : 'GroupStickers.Removed'));
  }
}

function onQuery(event: Event) {
  controller.setQuery((event.currentTarget as HTMLInputElement).value);
}

function onOwnSetKeydown(set: StickerSet.stickerSet, event: KeyboardEvent) {
  if(event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  if(!isGroupStickerSetCurrent(state.value.currentSet, set)) void applySet(set);
}

function isCurrent(set: StickerSet.stickerSet) {
  return isGroupStickerSetCurrent(state.value.currentSet, set);
}

function currentActionLabel(set: StickerSet.stickerSet) {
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
  thumbQueue?.clear();
  thumbHosts.clear();
  props.tab.container.classList.remove('group-stickers-container');
  lifecycle.dispose();
});
</script>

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
