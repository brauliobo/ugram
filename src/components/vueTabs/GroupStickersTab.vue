<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import rootScope from '@lib/rootScope';
import DsButton from '@/vue/common/DsButton.vue';
import DsRow from '@/vue/common/DsRow.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsStack from '@/vue/common/DsStack.vue';
import DsStateBlock from '@/vue/common/DsStateBlock.vue';
import StickerMedia from '@components/vueTabs/StickerMedia.vue';
import StickerSetPreview from '@components/vueTabs/StickerSetPreview.vue';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import {createGroupStickersController, isGroupStickerSetCurrent} from '@components/vueTabs/groupStickersModel';
import {appImManager} from '@lib/appImManagerInstance';
import anchorCallback from '@helpers/dom/anchorCallback';

const props = defineProps({
  tab: {type: Object, required: true},
  payload: {type: Object, required: true},
  managers: {type: Object, required: false},
  eventSource: {type: Object, required: false},
  mediaControllerFactory: {type: Function, required: false},
  openSetAction: {type: Function, required: false},
  showToastAction: {type: Function, required: false},
  showLevelToastAction: {type: Function, required: false},
  openStickersBotAction: {type: Function, required: false}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = props.managers ? undefined : createManagerAccess(props.tab.managers);
const managers = props.managers || {
  appChatsManager: managerAccess.get('appChatsManager'),
  appProfileManager: managerAccess.get('appProfileManager'),
  appStickersManager: managerAccess.get('appStickersManager'),
  getAppConfig: () => import('@lib/apiManagerProxy').then(({default: apiManagerProxy}) => apiManagerProxy.getAppConfig())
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
const previewSet = ref();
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
    if(!disposed) console.error('group stickers error', error);
  }
});
const unsubscribe = controller.subscribe((nextState) => {
  state.value = nextState;
});
const searchCaption = computed(() => isEmoji ? 'GroupEmojiPack.LinkInfo' : 'GroupStickers.LinkInfo');
const searchPlaceholder = computed(() => isEmoji ? 'GroupEmojiPack.LinkPlaceholder' : 'GroupStickers.LinkPlaceholder');
const notFoundCaption = computed(() => isEmoji ? 'AddEmojiNotFound' : 'GroupStickers.NotFound');
const displayedSet = computed(() => state.value.searchFinished ? state.value.foundSet : (state.value.foundSet || state.value.currentSet));
const requiredLevel = computed(() => state.value.appConfig.group_emoji_stickers_level_min ?? 0);

async function openSet(set) {
  if(props.openSetAction) {
    await props.openSetAction(set, isEmoji);
    return;
  }
  previewSet.value = set;
}

async function openStickersBot() {
  if(props.openStickersBotAction) {
    await props.openStickersBotAction();
    return;
  }
  if(disposed) return;
  appImManager.openUsername({userName: 'stickers'});
}

async function renderCreateInfo() {
  const {default: I18n} = await import('@lib/langPack');
  if(disposed || !createInfoHost.value) return;
  const anchor = anchorCallback(() => void openStickersBot());
  createInfoHost.value.replaceChildren(I18n.i18n(isEmoji ? 'GroupEmojiPack.CreateInfo' : 'GroupStickers.CreateInfo', [anchor]));
}

async function showLevelToast() {
  if(props.showLevelToastAction) {
    await props.showLevelToastAction(requiredLevel.value);
    return;
  }
  const [{hideToast, toastNew}, {default: openBoosts}] = await Promise.all([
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

async function showToast(langPackKey) {
  if(props.showToastAction) {
    await props.showToastAction(langPackKey);
    return;
  }
  const {toastNew} = await import('@components/toast');
  if(!disposed) toastNew({langPackKey});
}

async function applySet(set, event) {
  event?.stopPropagation?.();
  const result = await controller.applySet(set);
  if(result === 'level-required') {
    await showLevelToast();
  } else if(result === 'failed') {
    await showToast('Error.AnError');
  } else if(result === 'applied') {
    await showToast(set ? (isEmoji ? 'GroupEmojiPack.Updated' : 'GroupStickers.Updated') : (isEmoji ? 'GroupEmojiPack.Removed' : 'GroupStickers.Removed'));
  }
}

function onQuery(event) {
  controller.setQuery(event.currentTarget.value);
}

function onOwnSetKeydown(set, event) {
  if(event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  if(!isGroupStickerSetCurrent(state.value.currentSet, set)) void applySet(set);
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
  previewSet.value = undefined;
  unsubscribe();
  controller.dispose();
  props.tab.container.classList.remove('group-stickers-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
DsStack.group-stickers-tab(
  gap="sm"
  data-testid="group-stickers-tab"
  :data-mode="isEmoji ? 'emoji' : 'stickers'"
  :data-ready="state.status === 'ready' ? 'true' : 'false'"
  :data-error="state.status === 'error' ? 'true' : 'false'"
)
  DsStateBlock(
    v-if="state.status === 'loading'"
    kind="loading"
    :message="t('Loading')"
    test-id="group-stickers-loading"
    compact
  )
  template(v-else-if="state.status === 'ready'")
    DsSection(
      variant="card"
      gap="sm"
      :caption="t(searchCaption)"
      data-group-stickers-section="search"
    )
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
      DsStateBlock(
        v-if="state.searching && !displayedSet"
        kind="loading"
        :message="t('Loading')"
        aria-live="polite"
        :aria-label="t('Loading')"
        compact
      )
      template(v-if="displayedSet")
        DsRow.group-stickers-set-row.is-clickable(
          single-line
          role="button"
          tabindex="0"
          :data-sticker-set="setKey(displayedSet)"
          test-id="group-stickers-search-result"
          @click="openSet(displayedSet)"
          @keydown.enter.prevent="openSet(displayedSet)"
          @keydown.space.prevent="openSet(displayedSet)"
        )
          template(#leading="")
            .group-stickers-thumb(:data-testid="`group-stickers-thumb-${setKey(displayedSet)}`")
              StickerMedia(:set="displayedSet" :manager="managers.appStickersManager" :controller-factory="mediaControllerFactory" :size="36")
          .group-stickers-title(v-html="wrapEmojiText(displayedSet.title)")
          .group-stickers-subtitle {{ t(isEmoji ? 'EmojiCount' : 'Stickers', [displayedSet.count]) }}
          template(#trailing="")
            .group-stickers-set-action
              DsButton(
                v-if="isCurrent(displayedSet)"
                variant="danger"
                size="sm"
                icon="delete"
                :aria-label="currentActionLabel(displayedSet)"
                test-id="group-stickers-remove"
                @click="applySet(undefined, $event)"
              )
              DsButton(
                v-else
                variant="primary"
                size="sm"
                test-id="group-stickers-apply-search"
                @click="applySet(displayedSet, $event)"
              ) {{ t('Stickers.SearchAdd') }}
      DsStateBlock(
        v-if="state.searchFinished && !state.foundSet"
        kind="empty"
        :message="t(notFoundCaption)"
        role="status"
        aria-live="polite"
        test-id="group-stickers-not-found"
        compact
      )

    DsSection(
      :title="t(isEmoji ? 'GroupEmojiPack.MyPacks' : 'GroupStickers.MySets')"
      variant="card"
      gap="xs"
      data-group-stickers-section="own"
    )
      DsRow.group-stickers-set-row(
        v-for="set in state.sets"
        :key="setKey(set)"
        clickable
        single-line
        :data-sticker-set="setKey(set)"
        :test-id="`group-stickers-own-${setKey(set)}`"
        @click="!isCurrent(set) && applySet(set)"
        @keydown="onOwnSetKeydown(set, $event)"
      )
        template(#leading="")
          .group-stickers-thumb(:data-testid="`group-stickers-own-thumb-${setKey(set)}`")
            StickerMedia(:set="set" :manager="managers.appStickersManager" :controller-factory="mediaControllerFactory" :size="36")
        .group-stickers-title(v-html="wrapEmojiText(set.title)")
        .group-stickers-subtitle {{ t(isEmoji ? 'EmojiCount' : 'Stickers', [set.count]) }}
        template(#trailing="")
          .group-stickers-set-action
            span.group-stickers-radio(:class="{'is-checked': isCurrent(set)}" aria-hidden="true")
      template(#caption)
        span(ref="createInfoHost")
  StickerSetPreview(
    v-if="previewSet"
    :set="previewSet"
    :manager="managers.appStickersManager"
    :event-source="eventSource || rootScope"
    :is-emoji="isEmoji"
    :media-controller-factory="mediaControllerFactory"
    @close="previewSet = undefined"
    @error="(error) => console.error('group sticker preview error', error)"
  )
</template>

<style scoped>
.group-stickers-set-row {
  min-height: var(--ds-space-14);
}

.group-stickers-thumb {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
}

.group-stickers-title {
  font-size: var(--ds-text-xl);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-snug);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.group-stickers-subtitle {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-snug);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.group-stickers-set-action {
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

.group-stickers-radio {
  --size: var(--ds-space-5-5);
  display: inline-block;
  position: relative;
  box-sizing: border-box;
  flex: 0 0 var(--size);
  width: var(--size);
  height: var(--size);
  border-radius: var(--ds-radius-round);
  border: var(--ds-border-secondary);
  transition: border-color var(--ds-duration-fast) var(--ds-ease-standard);
}

.group-stickers-radio::before {
  content: '';
  position: absolute;
  left: var(--ds-pct-50);
  top: var(--ds-pct-50);
  transform: translate(var(--ds-pct-neg-50), var(--ds-pct-neg-50)) scale(0);
  width: var(--ds-space-3);
  height: var(--ds-space-3);
  border-radius: var(--ds-radius-round);
  background: var(--primary-color);
  transition: transform var(--ds-duration-fast) var(--ds-ease-standard);
}

.group-stickers-radio.is-checked {
  border-color: var(--primary-color);
}

.group-stickers-radio.is-checked::before {
  transform: translate(var(--ds-pct-neg-50), var(--ds-pct-neg-50)) scale(1);
}
</style>
