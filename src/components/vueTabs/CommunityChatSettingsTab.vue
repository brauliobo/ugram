<script setup>
import {ChatRight} from '@backend/model';
import {computed, onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import Section from '@/vue/common/layout/Section.vue';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import Radio from '@/vue/common/inputs/Radio.vue';
import CommunityPeerRow from '@components/vueTabs/CommunityPeerRow.vue';
import {getCommunityPeerPresentation, saveCommunityChatSettings} from '@components/vueTabs/communityManagementModel';
import backend from '@backend';

const props = defineProps({
  tab: {type: Object, required: true},
  payload: {type: Object, required: true},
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

async function confirmSuggestion(suggestionKey) {
  if(props.confirmSuggestion) return props.confirmSuggestion(suggestionKey);
  try {
    const {default: confirmationPopup} = await import('@components/confirmationPopup');
    await confirmationPopup({
      titleLangKey: 'Community.AddTo',
      descriptionLangKey: suggestionKey,
      button: {langKey: 'Add'}
    });
    return true;
  } catch{
    return false;
  }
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

async function save() {
  if(!canSave.value) return;
  saving.value = true;
  try {
    await saveCommunityChatSettings({
      communityId: props.payload.communityId,
      peerId: props.payload.peerId,
      mode: mode.value,
      visibility: visibility.value,
      onSave: props.payload.onSave,
      canManageLinkedPeers: (communityId) => backend.communities.can(communityId.toPeerId(true), ChatRight.MANAGE_LINKED_PEERS),
      togglePeerLink: (options) => backend.communities.togglePeerLink(options),
      getPeersLimit: (isBot) => backend.communities.getPeersLimit(isBot),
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
  } catch(error) {
    console.error('save community chat settings error', error);
  } finally {
    saving.value = false;
  }
}

function cancel() {
  if(!saving.value) props.tab.close();
}

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);
onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
Stack.community-chat-settings-tab(gap="sm" data-testid="community-chat-settings-tab" :aria-busy="saving")
  Section(variant="card" :padded="false")
    CommunityPeerRow(
      :peer-id="payload.peerId"
      :middleware="tab.middleware"
      :peers-adapter="peersAdapter"
      :interactive="false"
      data-testid="community-chat-settings-peer"
    )
  Section(variant="card" :padded="false" gap="xs")
    SectionHeader(:title="t('Community.ChatVisibility')")
    p.community-chat-settings-caption {{ t('Community.VisibilityImmutable') }}
    Stack.community-chat-settings-options(gap="sm" role="radiogroup" :aria-label="t('Community.ChatVisibility')")
      Radio(
        v-model="visibility"
        :name="visibilityRadioName"
        value="visible"
        :label="t('Community.Visible')"
        :subtitle="t('Community.VisibleInfo')"
        input-test-id="community-chat-settings-visible"
        @change="visibility = 'visible'"
      )
      Radio(
        v-model="visibility"
        :name="visibilityRadioName"
        value="hidden"
        :label="t('Community.Hidden')"
        :subtitle="t('Community.HiddenInfo')"
        input-test-id="community-chat-settings-hidden"
        @change="visibility = 'hidden'"
      )
  Stack.community-chat-settings-actions(direction="row" gap="sm")
    Button(
      variant="primary"
      size="md"
      full-width
      :disabled="!canSave"
      :loading="saving"
      test-id="community-chat-settings-save"
      @click="save"
    ) {{ t(mode === 'add' ? 'Community.AddTo' : 'Community.SaveChanges') }}
    Button(
      variant="ghost"
      size="md"
      full-width
      :disabled="saving"
      test-id="community-chat-settings-cancel"
      @click="cancel"
    ) {{ t('Cancel') }}
</template>

<style scoped>
.community-chat-settings-caption {
  margin: 0;
  padding: 0 var(--ds-space-4) var(--ds-space-1);
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-normal);
}

.community-chat-settings-options {
  padding: var(--ds-space-2) var(--ds-space-4) var(--ds-space-3);
}

.community-chat-settings-actions {
  padding: var(--ds-space-2) var(--ds-space-4);
}
</style>
