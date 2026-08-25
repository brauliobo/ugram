<script setup vapor>var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import {computed, onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import CommunityPeerRow from '@components/vueTabs/CommunityPeerRow.vue';
import {getCommunityPeerPresentation, saveCommunityChatSettings} from '@components/vueTabs/communityManagementModel';
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: true},
    managers: {type: Object, required: true},
    navigation: {type: Object, required: true},
    peer: {type: Object, required: false},
    peersAdapter: {type: Object, required: false},
    confirmSuggestion: {type: Function, required: false},
    showPeersLimit: {type: Function, required: false},
    notify: {type: Function, required: false}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const visibility = ref(props.payload.initialVisibility || 'visible');
const saving = ref(false);
const presentation = computed(() => getCommunityPeerPresentation(props.peer));
const mode = computed(() => props.payload.mode || 'settings');
const canSave = computed(() => ['visible', 'hidden'].includes(visibility.value) && !saving.value);
const visibilityRadioName = `community-visibility-${Math.random().toString(36).slice(2)}`;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function notify(key) {
    if(props.notify) {
        props.notify(key);
        return;
    }
    void import('@components/toast').then(({toastNew}) => toastNew({langPackKey: key}));
}
function confirmSuggestion(suggestionKey) {
    return __awaiter(this, void 0, void 0, function* () {
        if(props.confirmSuggestion)
            return props.confirmSuggestion(suggestionKey);
        try {
            const {default: confirmationPopup} = yield import('@components/confirmationPopup');
            yield confirmationPopup({
                titleLangKey: 'Community.AddTo',
                descriptionLangKey: suggestionKey,
                button: {langKey: 'Add'}
            });
            return true;
        }
        catch(_a) {
            return false;
        }
    });
}
function showPeersLimit(limit, isBot) {
    if(props.showPeersLimit) {
        props.showPeersLimit(limit, isBot);
        return;
    }
    void import('@components/toast').then(({toastNew}) => toastNew({
        langPackKey: isBot ? 'Community.BotPeersLimit' : 'Community.PeersLimit',
        langPackArguments: [limit]
    }));
}
function save() {
    return __awaiter(this, void 0, void 0, function* () {
        if(!canSave.value)
            return;
        saving.value = true;
        try {
            yield saveCommunityChatSettings({
                communityId: props.payload.communityId,
                peerId: props.payload.peerId,
                mode: mode.value,
                visibility: visibility.value,
                onSave: props.payload.onSave,
                canManageLinkedPeers: (communityId) => props.managers.appCommunitiesManager.canManageLinkedPeers(communityId),
                togglePeerLink: (options) => props.managers.appCommunitiesManager.togglePeerLink(options),
                getPeersLimit: (isBot) => props.managers.appCommunitiesManager.getPeersLimit(isBot),
                confirmSuggestion,
                suggestionKey: presentation.value.suggestionKey,
                showPeersLimit,
                returnToEditChat: props.payload.returnToEditChat,
                returnToEditCommunity: props.payload.returnToEditCommunity,
                closeTo: props.navigation.closeTo,
                close: () => props.tab.close(),
                notify,
                addedKey: presentation.value.addedKey
            });
        }
        catch(error) {
            console.error('save community chat settings error', error);
        }
        finally {
            saving.value = false;
        }
    });
}
function cancel() {
    if(!saving.value)
        props.tab.close();
}
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
onBeforeUnmount(() => {
    lifecycle.dispose();
});
</script>

<template lang="pug">
div.community-chat-settings-tab(data-testid="community-chat-settings-tab" :aria-busy="saving")
  section.sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        CommunityPeerRow(
          :peer-id="payload.peerId"
          :middleware="tab.middleware"
          :peers-adapter="peersAdapter"
          :interactive="false"
          data-testid="community-chat-settings-peer"
        )
  section.sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-name {{ t('Community.ChatVisibility') }}
      .sidebar-left-section-caption.sidebar-left-section-content {{ t('Community.VisibilityImmutable') }}
      .sidebar-left-section-content(role="radiogroup" :aria-label="t('Community.ChatVisibility')")
        label.row.row-clickable.hover-effect.row-with-padding
          input(
            type="radio"
            :name="visibilityRadioName"
            value="visible"
            v-model="visibility"
            data-testid="community-chat-settings-visible"
            @change="visibility = 'visible'"
          )
          .row-title-row.row-row
            .row-title {{ t('Community.Visible') }}
        .sidebar-left-section-caption.sidebar-left-section-content {{ t('Community.VisibleInfo') }}
        label.row.row-clickable.hover-effect.row-with-padding
          input(
            type="radio"
            :name="visibilityRadioName"
            value="hidden"
            v-model="visibility"
            data-testid="community-chat-settings-hidden"
            @change="visibility = 'hidden'"
          )
          .row-title-row.row-row
            .row-title {{ t('Community.Hidden') }}
        .sidebar-left-section-caption.sidebar-left-section-content {{ t('Community.HiddenInfo') }}
  .community-chat-settings-actions
    button.btn-primary(type="button" :disabled="!canSave" data-testid="community-chat-settings-save" @click="save")
      | {{ t(mode === 'add' ? 'Community.AddTo' : 'Community.SaveChanges') }}
    button.btn-transparent(type="button" :disabled="saving" data-testid="community-chat-settings-cancel" @click="cancel")
      | {{ t('Cancel') }}
</template>
