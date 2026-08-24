<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { createAdapterLifecycle, createI18nAdapter, createManagerAccess } from '@/vue/adapters';
import { createChatReactionsController, getInitialChatReactions, getReactionMode } from '@components/vueTabs/chatReactionsModel';
const props = defineProps({
    tab: { type: Object, required: true },
    chatId: { type: [String, Number], required: true },
    managers: { type: Object, required: false }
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
const languageVersion = ref(0);
const isBroadcast = ref(false);
const availableReactions = ref([]);
const stateVersion = ref(0);
const modeOptions = [
    { value: 'chatReactionsAll', key: 'AllReactions' },
    { value: 'chatReactionsSome', key: 'SomeReactions' },
    { value: 'chatReactionsNone', key: 'NoReactions' }
];
let controller;
let saveTimer;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
const mode = computed(() => {
    stateVersion.value;
    return controller ? getReactionMode(controller.getState()) : 'chatReactionsNone';
});
const selectedEmoticons = computed(() => {
    stateVersion.value;
    return (controller === null || controller === void 0 ? void 0 : controller.getSelectedEmoticons()) || new Set();
});
const toggleCaption = computed(() => {
    stateVersion.value;
    if (isBroadcast.value)
        return 'EnableReactionsChannelInfo';
    if (mode.value === 'chatReactionsAll')
        return 'EnableAllReactionsInfo';
    if (mode.value === 'chatReactionsNone')
        return 'DisableReactionsInfo';
    return 'EnableSomeReactionsInfo';
});
function sync() {
    stateVersion.value++;
}
function scheduleSave() {
    if (saveTimer)
        clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
        saveTimer = undefined;
        void (controller === null || controller === void 0 ? void 0 : controller.save().catch((error) => console.error('save chat reactions error', error)));
    }, 3000);
}
function setMode(nextMode) {
    controller === null || controller === void 0 ? void 0 : controller.setMode(nextMode);
    sync();
    scheduleSave();
}
function onModeChange(nextMode) {
    setMode(nextMode);
}
function setBroadcastEnabled(enabled) {
    controller === null || controller === void 0 ? void 0 : controller.setBroadcastEnabled(enabled);
    sync();
    scheduleSave();
}
function toggleEmoticon(emoticon, enabled) {
    controller === null || controller === void 0 ? void 0 : controller.toggleEmoticon(emoticon, enabled);
    sync();
    scheduleSave();
}
function onBroadcastChange(event) {
    setBroadcastEnabled(event.target.checked);
}
function onEmoticonChange(emoticon, event) {
    toggleEmoticon(emoticon, event.target.checked);
}
function isSelected(emoticon) {
    return selectedEmoticons.value.has(emoticon);
}
function load() {
    return __awaiter(this, void 0, void 0, function* () {
        const [reactions, chatFull, broadcast] = yield Promise.all([
            managers.reactionsManager.getActiveAvailableReactions(),
            managers.profileManager.getChatFull(props.chatId),
            managers.chatsManager.isBroadcast(props.chatId)
        ]);
        availableReactions.value = reactions;
        isBroadcast.value = broadcast;
        const initial = getInitialChatReactions(chatFull);
        controller = createChatReactionsController(initial, reactions, broadcast, (next) => managers.chatsManager.setChatAvailableReactions(props.chatId, next));
        loaded.value = true;
        sync();
    });
}
onMounted(() => {
    props.tab.container.classList.add('edit-peer-container', 'chat-reactions-container');
    void load().catch((error) => console.error('load chat reactions error', error));
});
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
onBeforeUnmount(() => {
    if (saveTimer)
        clearTimeout(saveTimer);
    if (controller === null || controller === void 0 ? void 0 : controller.hasChanges()) {
        void controller.save().catch((error) => console.error('save chat reactions error', error));
    }
    controller === null || controller === void 0 ? void 0 : controller.dispose();
    props.tab.container.classList.remove('edit-peer-container', 'chat-reactions-container');
    lifecycle.dispose();
});</script>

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
