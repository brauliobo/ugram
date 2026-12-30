<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {getIconContent} from '@components/icon';
import createContextMenu from '@helpers/dom/createContextMenu';
import Sortable from '@helpers/dom/sortable';
import {getMiddleware} from '@helpers/middleware';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import rootScope from '@lib/rootScope';
import StickerMedia from '@components/vueTabs/StickerMedia.vue';
import StickerSetPreview from '@components/vueTabs/StickerSetPreview.vue';
import {createStickersAndEmojiController} from '@components/vueTabs/stickersAndEmojiController';
import {STICKER_SUGGESTION_LABELS, updateStickersAndEmojiSettings} from '@components/vueTabs/stickersAndEmojiModel';
import {
  isReplaceEmoticonsEnabled,
  setReplaceEmoticonsEnabled,
  subscribeReplaceEmoticons
} from '@helpers/dom/emoticonReplacer';
import {createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import DsRow from '@/vue/common/DsRow.vue';
import DsStateBlock from '@/vue/common/DsStateBlock.vue';

const props = defineProps({
  controllerFactory: {type: Function, required: false},
  eventSource: {type: Object, required: false},
  managers: {type: Object, required: false},
  mediaControllerFactory: {type: Function, required: false},
  settingsAdapter: {type: Object, required: false},
  tab: {type: Object, required: true}
});

const lifecycle = createAdapterLifecycle();
const settingsAdapter = props.settingsAdapter || createAppSettingsAdapter();
const i18n = createI18nAdapter();
const managerAccess = props.managers ? undefined : createManagerAccess();
const managers = props.managers || {
  stickersManager: managerAccess.get('appStickersManager'),
  reactionsManager: managerAccess.get('appReactionsManager'),
  emojiManager: managerAccess.get('appEmojiManager')
};
const settings = shallowRef(settingsAdapter.getSnapshot());
const languageVersion = ref(0);
const stickerList = ref();
const suggestionRow = ref();
const previewSet = ref();
const contextMenuMiddleware = getMiddleware();
const sortableMiddleware = getMiddleware();
const controller = (props.controllerFactory || createStickersAndEmojiController)({
  stickersManager: managers.stickersManager,
  reactionsManager: managers.reactionsManager,
  emojiManager: managers.emojiManager,
  eventSource: props.eventSource || rootScope,
  onError: (error) => console.error('stickers and emoji error', error)
});
const snapshot = ref(controller.getSnapshot());
const unsubscribe = controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
const replaceEmoticons = ref(isReplaceEmoticonsEnabled());
const unsubscribeReplaceEmoticons = subscribeReplaceEmoticons((nextEnabled) => {
  replaceEmoticons.value = nextEnabled;
});
let suggestionContextMenu;

const isRTL = computed(() => {
  languageVersion.value;
  return i18n.getSnapshot().isRTL;
});
const suggestionLabel = computed(() => t(STICKER_SUGGESTION_LABELS[settings.value.stickers.suggest]));

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function setSetting(path, value) {
  const nextSettings = updateStickersAndEmojiSettings(settings.value, path, value);
  settings.value = {...settings.value, stickers: nextSettings.stickers, emoji: nextSettings.emoji};
  void settingsAdapter.setPath(path, value);
}

function setBooleanSetting(path, event) {
  setSetting(path, event.currentTarget.checked);
}

function onReplaceEmoticonsChange(event) {
  replaceEmoticons.value = setReplaceEmoticonsEnabled(event.currentTarget.checked);
}

function setStickerSuggestion(value) {
  if(settings.value.stickers.suggest !== value)
    setSetting(['stickers', 'suggest'], value);
}

function reorderStickerSets() {
  const order = [...(stickerList.value?.children || [])].map((element) => element.dataset.id).filter(Boolean);
  void controller.reorder(order);
}

settingsAdapter.subscribe(({settings: nextSettings}) => settings.value = nextSettings, lifecycle);
i18n.subscribe(() => languageVersion.value++, lifecycle);

onMounted(() => {
  if(suggestionRow.value) {
    suggestionContextMenu = createContextMenu({
      buttons: [{icon: 'stickers_face', text: 'SuggestStickersAll', onClick: () => setStickerSuggestion('all')}, {
        icon: 'newprivate',
        text: 'SuggestStickersInstalled',
        onClick: () => setStickerSuggestion('installed')
      }, {icon: 'stop', text: 'SuggestStickersNone', onClick: () => setStickerSuggestion('none')}],
      listenTo: suggestionRow.value,
      middleware: contextMenuMiddleware.get(),
      listenForClick: true
    });
  }
  if(stickerList.value) {
    new Sortable({
      list: stickerList.value,
      middleware: sortableMiddleware.get(),
      onSort: reorderStickerSets
    });
  }
  void controller.load();
});

onBeforeUnmount(() => {
  previewSet.value = undefined;
  unsubscribe();
  unsubscribeReplaceEmoticons();
  controller.dispose();
  suggestionContextMenu?.destroy();
  contextMenuMiddleware.destroy();
  sortableMiddleware.destroy();
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.stickers-emoji-settings(
  data-testid="stickers-emoji-settings"
  :dir="isRTL ? 'rtl' : 'ltr'"
  :data-stickers-load-error="snapshot.stickersError ? 'true' : 'false'"
  :data-quick-reaction-load-error="snapshot.quickReactionError ? 'true' : 'false'"
)
  .sidebar-left-section-container(data-testid="stickers-options-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          button.row.row-with-icon.no-subtitle.row-clickable.hover-effect.row-with-padding(type="button" data-testid="stickers-quick-reaction" @click="props.tab.openQuickReaction")
            .row-title-row.row-row
              .row-title {{ t('DoubleTapSetting') }}
            .row-media.row-media-small(data-testid="stickers-quick-reaction-media")
              StickerMedia(v-if="snapshot.quickReactionDocument" :document="snapshot.quickReactionDocument" :manager="managers.stickersManager" :controller-factory="mediaControllerFactory" :size="32" group="none")
            span.row-icon.tgico.stickers_face(aria-hidden="true") {{ getIconContent('stickers_face') }}
          button.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(type="button" data-testid="stickers-suggestion" ref="suggestionRow")
            .row-title-row.row-row
              .row-title {{ t('Stickers.SuggestStickers') }}
              .row-title.row-title-right.row-title-right-secondary {{ suggestionLabel }}
            span.row-icon.tgico.lamp(aria-hidden="true") {{ getIconContent('lamp') }}
          label.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('InstalledStickers.LoopAnimated') }}
              .row-title.row-title-right
                .checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="stickers-loop" :checked="settings.stickers.loop" :aria-label="t('InstalledStickers.LoopAnimated')" @change="setBooleanSetting(['stickers', 'loop'], $event)")
                  .checkbox-toggle
                    .checkbox-toggle-circle
            span.row-icon.tgico.flip(aria-hidden="true") {{ getIconContent('flip') }}
    .sidebar-left-section-caption {{ t('LoopAnimatedStickersInfo') }}

  .sidebar-left-section-container(data-testid="stickers-emoji-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Emoji') }}
          label.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('GeneralSettings.EmojiPrediction') }}
              .row-title.row-title-right
                .checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="stickers-emoji-prediction" :checked="settings.emoji.suggest" :aria-label="t('GeneralSettings.EmojiPrediction')" @change="setBooleanSetting(['emoji', 'suggest'], $event)")
                  .checkbox-toggle
                    .checkbox-toggle-circle
            span.row-icon.tgico.lamp(aria-hidden="true") {{ getIconContent('lamp') }}
          label.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('GeneralSettings.BigEmoji') }}
              .row-title.row-title-right
                .checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="stickers-big-emoji" :checked="settings.emoji.big" :aria-label="t('GeneralSettings.BigEmoji')" @change="setBooleanSetting(['emoji', 'big'], $event)")
                  .checkbox-toggle
                    .checkbox-toggle-circle
            span.row-icon.tgico.smile(aria-hidden="true") {{ getIconContent('smile') }}
          label.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title Replace emoticons with emoji
              .row-title.row-title-right
                .checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(
                    type="checkbox"
                    data-testid="stickers-replace-emoticons"
                    :checked="replaceEmoticons"
                    aria-label="Replace emoticons with emoji"
                    @change="onReplaceEmoticonsChange"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle
            span.row-icon.tgico.replace(aria-hidden="true") {{ getIconContent('replace') }}

  .sidebar-left-section-container(data-testid="stickers-dynamic-order-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('DynamicPackOrder') }}
          label.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('DynamicPackOrder') }}
              .row-title.row-title-right
                .checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="stickers-dynamic-pack-order" :checked="settings.stickers.dynamicPackOrder" :aria-label="t('DynamicPackOrder')" @change="setBooleanSetting(['stickers', 'dynamicPackOrder'], $event)")
                  .checkbox-toggle
                    .checkbox-toggle-circle
            span.row-icon.tgico.replace(aria-hidden="true") {{ getIconContent('replace') }}
    .sidebar-left-section-caption {{ t('DynamicPackOrderInfo') }}

  .sidebar-left-section-container(data-testid="stickers-installed-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Telegram.InstalledStickerPacksController') }}
          DsStateBlock(v-if="snapshot.status === 'loading' && !snapshot.stickerSets.length" kind="loading" :message="t('Loading')" test-id="stickers-installed-loading" compact)
          DsStateBlock(v-else-if="snapshot.status === 'error' && !snapshot.stickerSets.length" kind="error" :message="t('Error.AnError')" test-id="stickers-installed-error" compact)
          DsStateBlock(v-else-if="snapshot.status === 'empty'" kind="empty" :message="t('GroupStickers.NotFound')" role="status" test-id="stickers-installed-empty" compact)
          .stickers-installed-list(v-else ref="stickerList" data-testid="stickers-installed-list")
            DsRow.stickers-set-row(
              v-for="stickerSet in snapshot.stickerSets"
              :key="String(stickerSet.id)"
              clickable
              single-line
              :data-id="String(stickerSet.id)"
              :test-id="'stickers-installed-set-' + String(stickerSet.id)"
              @click="previewSet = stickerSet"
            )
              template(#leading="")
                StickerMedia(:set="stickerSet" :manager="managers.stickersManager" :controller-factory="mediaControllerFactory" :size="36")
              .stickers-set-title(v-html="wrapEmojiText(stickerSet.title)")
              .stickers-set-subtitle {{ t('Stickers', [stickerSet.count]) }}
    .sidebar-left-section-caption {{ t('StickersBotInfo') }}
  .sidebar-left-section-container(v-if="snapshot.myStickerSets.length || snapshot.myStickersError" data-testid="stickers-owned-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('GroupStickers.MySets') }}
          DsStateBlock(v-if="snapshot.myStickersError" kind="error" :message="t('Error.AnError')" test-id="stickers-owned-error" compact)
          DsRow.stickers-set-row(
            v-for="stickerSet in snapshot.myStickerSets"
            :key="'owned-' + String(stickerSet.id)"
            clickable
            single-line
            :test-id="'stickers-owned-set-' + String(stickerSet.id)"
            @click="previewSet = stickerSet"
          )
            template(#leading="")
              StickerMedia(:set="stickerSet" :manager="managers.stickersManager" :controller-factory="mediaControllerFactory" :size="36")
            .stickers-set-title(v-html="wrapEmojiText(stickerSet.title)")
            .stickers-set-subtitle {{ t('Stickers', [stickerSet.count]) }}
  StickerSetPreview(
    v-if="previewSet"
    :set="previewSet"
    :manager="managers.stickersManager"
    :event-source="eventSource || rootScope"
    :media-controller-factory="mediaControllerFactory"
    @close="previewSet = undefined"
    @error="(error) => console.error('sticker preview error', error)"
  )
</template>

<style scoped>
.stickers-set-title {
  font-size: var(--ds-text-xl);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-snug);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stickers-set-subtitle {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-snug);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
