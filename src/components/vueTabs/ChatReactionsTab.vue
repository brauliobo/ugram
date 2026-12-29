<script setup>
import {nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import wrapSticker from '@components/wrappers/sticker';
import {getMiddleware} from '@helpers/middleware';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import DsFab from '@/vue/common/DsFab.vue';
import DsStateBlock from '@/vue/common/DsStateBlock.vue';
import DsSwitch from '@/vue/common/DsSwitch.vue';
import StandardRange from '@/vue/common/StandardRange.vue';
import {
  CHAT_REACTION_MODE_OPTIONS,
  createChatReactionsController,
  getInitialReactionSettings,
  getReactionArtworkDoc
} from '@components/vueTabs/chatReactionsModel';

const props = defineProps({
  tab: {type: Object, required: true},
  chatId: {type: [String, Number], required: true},
  managers: {type: Object, required: false}
});

const managerAccess = createManagerAccess();
const managers = props.managers || {
  reactionsManager: managerAccess.get('appReactionsManager'),
  profileManager: managerAccess.get('appProfileManager'),
  chatsManager: managerAccess.get('appChatsManager')
};

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const loaded = ref(false);
const loadError = ref(false);
const languageVersion = ref(0);
const isBroadcast = ref(false);
const availableReactions = shallowRef([]);
const reactionsListRef = ref(null);
const artworkMiddleware = getMiddleware();
const snapshot = shallowRef({
  mode: 'chatReactionsNone',
  selectedEmoticons: new Set(),
  customReactionIds: [],
  allowCustom: false,
  paidEnabled: false,
  reactionsLimit: 11,
  maxReactionsLimit: 11,
  boostsApplied: 0,
  hasChanges: false,
  isSaving: false,
  toggleCaptionKey: 'DisableReactionsInfo'
});

let controller;
let unsubscribe;

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function notifyError(error) {
  console.error('save chat reactions error', error);
  void import('@components/toast').then(({toastNew}) => toastNew({langPackKey: 'Error.AnError'}));
}

function mutateAndSchedule(fn) {
  if(!controller) {
    return;
  }
  fn();
  controller.scheduleSave();
}

function onModeChange(nextMode) {
  mutateAndSchedule(() => controller.setMode(nextMode));
}

function onBroadcastChange(enabled) {
  mutateAndSchedule(() => controller.setBroadcastEnabled(enabled));
}

function onAllowCustomChange(enabled) {
  mutateAndSchedule(() => controller.setAllowCustom(enabled));
}

function onPaidChange(enabled) {
  mutateAndSchedule(() => controller.setPaidEnabled(enabled));
}

function onLimitChange(limit) {
  mutateAndSchedule(() => controller.setReactionsLimit(limit));
}

function onEmoticonChange(emoticon, event) {
  mutateAndSchedule(() => controller.toggleEmoticon(emoticon, event.target.checked));
}

function isSelected(emoticon) {
  return snapshot.value.selectedEmoticons.has(emoticon);
}

async function hydrateReactionArtwork() {
  await nextTick();
  artworkMiddleware.clean();
  const container = reactionsListRef.value;
  if(!container || !availableReactions.value.length) {
    return;
  }
  const mw = artworkMiddleware.get();
  const byEmoji = new Map(availableReactions.value.map((item) => [item.reaction, item]));
  const hosts = container.querySelectorAll('[data-reaction-artwork]');
  for(const host of hosts) {
    const item = byEmoji.get(host.dataset.reactionArtwork);
    const doc = getReactionArtworkDoc(item);
    if(!doc) {
      host.textContent = item?.reaction || '';
      continue;
    }
    host.replaceChildren();
    void wrapSticker({
      doc,
      div: host,
      width: 28,
      height: 28,
      play: false,
      loop: false,
      static: true,
      middleware: mw
    }).catch(() => {
      if(host.isConnected) {
        host.textContent = item?.reaction || '';
      }
    });
  }
}

async function load() {
  loadError.value = false;
  const [reactions, chatFull, broadcast] = await Promise.all([
    managers.reactionsManager.getActiveAvailableReactions(),
    managers.profileManager.getChatFull(props.chatId),
    managers.chatsManager.isBroadcast(props.chatId)
  ]);
  if(lifecycle.disposed) {
    return;
  }
  availableReactions.value = reactions || [];
  isBroadcast.value = broadcast;
  const settings = getInitialReactionSettings(chatFull, broadcast);
  controller = createChatReactionsController(
    settings.availableReactions,
    availableReactions.value,
    broadcast,
    (next, extraOptions) => extraOptions ?
      managers.chatsManager.setChatAvailableReactions(props.chatId, next, extraOptions) :
      managers.chatsManager.setChatAvailableReactions(props.chatId, next),
    {
      initialPaidEnabled: settings.paidEnabled,
      initialReactionsLimit: settings.reactionsLimit,
      hasExplicitLimit: settings.hasExplicitLimit,
      boostsApplied: settings.boostsApplied,
      maxReactionsLimit: settings.maxReactionsLimit,
      supportsExtendedOptions: broadcast || settings.hasExplicitLimit,
      onError: notifyError
    }
  );
  unsubscribe = controller.subscribe((next) => {
    snapshot.value = next;
  });
  loaded.value = true;
}

watch([loaded, () => snapshot.value.mode, availableReactions], () => {
  if(loaded.value && snapshot.value.mode === 'chatReactionsSome') {
    void hydrateReactionArtwork();
  }
});

function startLoad() {
  void load().catch((error) => {
    if(lifecycle.disposed) return;
    loadError.value = true;
    console.error('load chat reactions error', error);
    notifyError(error);
  });
}

onMounted(() => {
  props.tab.container.classList.add('edit-peer-container', 'chat-reactions-container');
  startLoad();
});

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

onBeforeUnmount(() => {
  if(controller?.hasChanges()) {
    void controller.save();
  }
  unsubscribe?.();
  controller?.dispose();
  artworkMiddleware.destroy();
  props.tab.container.classList.remove('edit-peer-container', 'chat-reactions-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.chat-reactions-tab(data-testid="chat-reactions-tab" :data-ready="loaded")
  template(v-if="loaded")
    .sidebar-left-section-container
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-section-name(v-if="!isBroadcast") {{ t('AvailableReactions') }}
          .sidebar-left-section-caption {{ t(snapshot.toggleCaptionKey) }}
          .row.no-subtitle.row-with-padding.row-with-toggle(v-if="isBroadcast" data-testid="chat-reactions-enabled")
            .row-title-row.row-row
              .row-title {{ t('EnableReactions') }}
              .row-title.row-title-right
                DsSwitch(
                  :checked="snapshot.mode === 'chatReactionsSome'"
                  :aria-label="t('EnableReactions')"
                  test-id="chat-reactions-enabled-switch"
                  @change="onBroadcastChange"
                )
          template(v-else="")
            label.row.row-clickable.hover-effect.row-with-padding(
              v-for="option in CHAT_REACTION_MODE_OPTIONS"
              :key="option.value"
              :data-testid="`chat-reactions-mode-${option.value.replace('chatReactions', '').toLowerCase()}`"
            )
              .row-title-row.row-row
                .row-title
                  .radio-field
                    input(
                      type="radio"
                      name="chat-reactions-mode"
                      :value="option.value"
                      :checked="snapshot.mode === option.value"
                      @change="onModeChange(option.value)"
                    )
                    .radio-field-main {{ t(option.key) }}
    .sidebar-left-section-container(v-if="!isBroadcast && snapshot.mode === 'chatReactionsAll'")
      .sidebar-left-section
        .sidebar-left-section-content
          .row.row-with-padding.row-with-toggle(data-testid="chat-reactions-allow-custom-row")
            .row-title-row.row-row
              .row-title {{ t('UserPermissions.Duration.Custom') }} {{ t('Emoji') }}
              .row-title.row-title-right
                DsSwitch(
                  :checked="snapshot.allowCustom"
                  :aria-label="`${t('UserPermissions.Duration.Custom')} ${t('Emoji')}`"
                  test-id="chat-reactions-allow-custom"
                  @change="onAllowCustomChange"
                )
            .row-subtitle-row.row-row(v-if="snapshot.boostsApplied > 0")
              .row-subtitle {{ t('BoostsLevel', [snapshot.boostsApplied]) }}
    .sidebar-left-section-container(v-if="snapshot.mode !== 'chatReactionsNone'")
      .sidebar-left-section
        .sidebar-left-section-content
          .chat-reactions-limit-header
            span.chat-reactions-limit-title {{ t('ReactionsPerPost') }}
            span.chat-reactions-limit-value(data-testid="chat-reactions-limit-value") {{ snapshot.reactionsLimit }}
          .chat-reactions-limit-control
            StandardRange(
              :model-value="snapshot.reactionsLimit"
              :min="1"
              :max="snapshot.maxReactionsLimit"
              :step="1"
              :aria-label="t('ReactionsPerPost')"
              input-test-id="chat-reactions-limit"
              @input="controller?.setReactionsLimit($event)"
              @change="onLimitChange"
            )
          .row.row-with-padding.row-with-toggle(v-if="isBroadcast" data-testid="chat-reactions-paid-row")
            .row-title-row.row-row
              .row-title {{ t('StarsReactionTitle') }}
              .row-title.row-title-right
                DsSwitch(
                  :checked="snapshot.paidEnabled"
                  :aria-label="t('StarsReactionTitle')"
                  test-id="chat-reactions-paid"
                  @change="onPaidChange"
                )
    .sidebar-left-section-container(:class="{hide: snapshot.mode !== 'chatReactionsSome'}")
      .sidebar-left-section
        .sidebar-left-section-content(ref="reactionsListRef")
          .sidebar-left-section-name {{ t('OnlyAllowThisReactions') }}
          .sidebar-left-section-caption(v-if="snapshot.boostsApplied > 0" data-testid="chat-reactions-boost-level")
            | {{ t('BoostsLevel', [snapshot.boostsApplied]) }}
          label.row.row-clickable.hover-effect.row-with-toggle(
            v-for="available in availableReactions"
            :key="available.reaction"
            :data-testid="`chat-reaction-${available.reaction}`"
          )
            .row-title-row.row-row
              .row-title.chat-reaction-row-title
                span.chat-reaction-artwork(:data-reaction-artwork="available.reaction" aria-hidden="true")
                  | {{ available.reaction }}
                span.chat-reaction-name {{ available.title || available.reaction }}
              label.checkbox-field.checkbox-field-toggle
                input.checkbox-field-input(
                  type="checkbox"
                  :checked="isSelected(available.reaction)"
                  @change="onEmoticonChange(available.reaction, $event)"
                )
                .checkbox-toggle
                  .checkbox-toggle-circle
    DsFab.chat-reactions-save(
      icon="check"
      :aria-label="t('Save')"
      :visible="snapshot.hasChanges"
      :class="{hide: !snapshot.hasChanges}"
      :busy="snapshot.isSaving"
      test-id="chat-reactions-save"
      @click="controller?.save()"
    )
  DsStateBlock(
    v-else-if="loadError"
    kind="error"
    :message="t('Error.AnError')"
    :action-label="t('Retry')"
    action-test-id="chat-reactions-retry"
    test-id="chat-reactions-error"
    compact
    @action="startLoad"
  )
  DsStateBlock(
    v-else=""
    kind="loading"
    :message="t('Loading')"
    test-id="chat-reactions-loading"
    compact
  )
</template>

<style scoped>
.chat-reactions-limit-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-2);
  padding: var(--ds-space-2) var(--ds-space-4) var(--ds-space-1);
}

.chat-reactions-limit-title {
  color: var(--primary-text-color);
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-medium);
}

.chat-reactions-limit-value {
  color: var(--primary-color);
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-semibold);
}

.chat-reactions-limit-control {
  padding: var(--ds-space-1) var(--ds-space-4) var(--ds-space-3);
}

.chat-reaction-row-title {
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-3);
  min-width: 0;
}

.chat-reaction-artwork {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-space-7);
  height: var(--ds-space-7);
  flex: 0 0 auto;
  font-size: var(--ds-text-xl);
  line-height: 1;
}

.chat-reaction-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
