<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import type {ChatReactions} from '@layer';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import {
  createChatReactionsController,
  getInitialChatReactions,
  getReactionMode,
  type ChatReactionsController,
  type ChatReactionsManagers
} from '@components/vueTabs/chatReactionsModel';

const props = defineProps<{
  tab: VueTabBridge & {container: HTMLElement},
  chatId: ChatId,
  managers?: ChatReactionsManagers
}>();

const managerAccess = createManagerAccess();
const managers = props.managers || {
  reactionsManager: managerAccess.get('appReactionsManager'),
  profileManager: managerAccess.get('appProfileManager'),
  chatsManager: managerAccess.get('appChatsManager')
};
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const loaded = ref(false);
const languageVersion = ref(0);
const isBroadcast = ref(false);
const availableReactions = ref<Awaited<ReturnType<ChatReactionsManagers['reactionsManager']['getActiveAvailableReactions']>>>([]);
const stateVersion = ref(0);
const modeOptions = [
  {value: 'chatReactionsAll', key: 'AllReactions'},
  {value: 'chatReactionsSome', key: 'SomeReactions'},
  {value: 'chatReactionsNone', key: 'NoReactions'}
] as const;
let controller: ChatReactionsController | undefined;
let saveTimer: ReturnType<typeof setTimeout> | undefined;

function t(key: Parameters<typeof i18nAdapter.t>[0]) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const mode = computed(() => {
  stateVersion.value;
  return controller ? getReactionMode(controller.getState()) : 'chatReactionsNone';
});

const selectedEmoticons = computed(() => {
  stateVersion.value;
  return controller?.getSelectedEmoticons() || new Set<string>();
});

const toggleCaption = computed(() => {
  stateVersion.value;
  if(isBroadcast.value) return 'EnableReactionsChannelInfo';
  if(mode.value === 'chatReactionsAll') return 'EnableAllReactionsInfo';
  if(mode.value === 'chatReactionsNone') return 'DisableReactionsInfo';
  return 'EnableSomeReactionsInfo';
});

function sync() {
  stateVersion.value++;
}

function scheduleSave() {
  if(saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = undefined;
    void controller?.save().catch((error) => console.error('save chat reactions error', error));
  }, 3000);
}

function setMode(nextMode: ChatReactions['_']) {
  controller?.setMode(nextMode);
  sync();
  scheduleSave();
}

function onModeChange(nextMode: ChatReactions['_']) {
  setMode(nextMode);
}

function setBroadcastEnabled(enabled: boolean) {
  controller?.setBroadcastEnabled(enabled);
  sync();
  scheduleSave();
}

function toggleEmoticon(emoticon: string, enabled: boolean) {
  controller?.toggleEmoticon(emoticon, enabled);
  sync();
  scheduleSave();
}

function onBroadcastChange(event: Event) {
  setBroadcastEnabled((event.target as HTMLInputElement).checked);
}

function onEmoticonChange(emoticon: string, event: Event) {
  toggleEmoticon(emoticon, (event.target as HTMLInputElement).checked);
}

function isSelected(emoticon: string) {
  return selectedEmoticons.value.has(emoticon);
}

async function load() {
  const [reactions, chatFull, broadcast] = await Promise.all([
    managers.reactionsManager.getActiveAvailableReactions(),
    managers.profileManager.getChatFull(props.chatId),
    managers.chatsManager.isBroadcast(props.chatId)
  ]);
  availableReactions.value = reactions;
  isBroadcast.value = broadcast;
  const initial = getInitialChatReactions(chatFull);
  controller = createChatReactionsController(
    initial,
    reactions,
    broadcast,
    (next) => managers.chatsManager.setChatAvailableReactions(props.chatId, next)
  );
  loaded.value = true;
  sync();
}

onMounted(() => {
  props.tab.container.classList.add('edit-peer-container', 'chat-reactions-container');
  void load().catch((error) => console.error('load chat reactions error', error));
});

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

onBeforeUnmount(() => {
  if(saveTimer) clearTimeout(saveTimer);
  if(controller?.hasChanges()) {
    void controller.save().catch((error) => console.error('save chat reactions error', error));
  }
  controller?.dispose();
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
          .sidebar-left-section-caption {{ t(toggleCaption) }}
          label.row.row-clickable.hover-effect.row-with-padding(v-if="isBroadcast" data-testid="chat-reactions-enabled")
            input(type="checkbox" :checked="mode === 'chatReactionsSome'" @change="onBroadcastChange")
            .row-title-row.row-row
              .row-title {{ t('EnableReactions') }}
          template(v-else)
            label.row.row-clickable.hover-effect.row-with-padding(v-for="option in modeOptions" :key="option.value" :data-testid="`chat-reactions-mode-${option.value.replace('chatReactions', '').toLowerCase()}`")
              input(type="radio" name="chat-reactions-mode" :value="option.value" :checked="mode === option.value" @change="onModeChange(option.value)")
              .row-title-row.row-row
                .row-title {{ t(option.key) }}
    .sidebar-left-section-container(:class="{hide: mode !== 'chatReactionsSome'}")
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-section-name {{ t('OnlyAllowThisReactions') }}
          label.row.row-clickable.hover-effect.row-with-padding(v-for="available in availableReactions" :key="available.reaction" :data-testid="`chat-reaction-${available.reaction}`")
            input(type="checkbox" :checked="isSelected(available.reaction)" @change="onEmoticonChange(available.reaction, $event)")
            .row-title-row.row-row
              .row-title {{ available.title || available.reaction }}
              .row-subtitle {{ available.reaction }}
</template>
