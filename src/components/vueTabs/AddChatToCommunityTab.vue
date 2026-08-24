<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { createAdapterLifecycle, createI18nAdapter } from '@/vue/adapters';
import { createCommunityCandidatesController } from '@components/vueTabs/communityManagementModel';
import styles from '@components/communities/addChatToCommunity.module.scss';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    managers: { type: Object, required: true },
    bridge: { type: Object, required: true },
    navigation: { type: Object, required: true }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const actionsHost = ref();
let selector;
let controller;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function openChatSettings(peerId) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        yield ((_b = (_a = props.navigation).openCommunityChatSettings) === null || _b === void 0 ? void 0 : _b.call(_a, {
            communityId: props.payload.communityId,
            peerId,
            mode: 'add',
            initialVisibility: 'visible',
            returnToEditCommunity: true
        }));
        props.tab.slider.removeTabFromHistory(props.tab);
    });
}
function createGroup() {
    var _a, _b;
    void ((_b = (_a = props.navigation).openNewGroup) === null || _b === void 0 ? void 0 : _b.call(_a, {
        onCreate: (chatId) => openChatSettings(chatId.toPeerId(true))
    }));
}
function createChannel() {
    var _a, _b;
    void ((_b = (_a = props.navigation).openNewChannel) === null || _b === void 0 ? void 0 : _b.call(_a, {
        onCreate: (chatId) => openChatSettings(chatId.toPeerId(true))
    }));
}
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
onMounted(() => {
    controller = createCommunityCandidatesController({
        managers: props.managers.appCommunitiesManager
    });
    selector = props.bridge.createPeerSelector({
        appendTo: props.tab.content,
        managers: props.tab.managers,
        middleware: props.tab.middleware,
        peerType: ['custom'],
        multiSelect: false,
        meAsSaved: false,
        placeholder: 'SearchPlaceholder',
        sectionNameLangPackKey: 'FilterChats',
        getMoreCustom: (query, middleware) => __awaiter(void 0, void 0, void 0, function* () {
            yield controller.load();
            if (!middleware())
                return;
            return {
                result: controller.getPeerIds(query),
                isEnd: true
            };
        }),
        onSelect: (peerId) => {
            void openChatSettings(peerId);
            return false;
        }
    });
    selector.section.container.classList.add(styles.listSection);
    if (actionsHost.value)
        selector.scrollable.prepend(actionsHost.value);
    selector.checkForTriggers();
    void controller.load().catch((error) => console.error('load community candidates error', error));
});
onBeforeUnmount(() => {
    selector === null || selector === void 0 ? void 0 : selector.container.remove();
    controller === null || controller === void 0 ? void 0 : controller.dispose();
    lifecycle.dispose();
});</script>

<template lang="pug">
div.community-add-chat-tab(data-testid="community-add-chat-tab" :data-ready="!!selector ? 'true' : 'false'")
  section(ref="actionsHost" data-testid="community-add-chat-actions")
    button.row.row-clickable.hover-effect.row-with-padding(
      type="button"
      data-testid="community-add-chat-new-group"
      @click="createGroup"
    )
      span.row-icon.tgico.tgico-newgroup(aria-hidden="true")
      .row-title-row.row-row
        .row-title {{ t('NewGroup') }}
    button.row.row-clickable.hover-effect.row-with-padding(
      type="button"
      data-testid="community-add-chat-new-channel"
      @click="createChannel"
    )
      span.row-icon.tgico.tgico-newchannel(aria-hidden="true")
      .row-title-row.row-row
        .row-title {{ t('NewChannel') }}
</template>
