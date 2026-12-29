<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import AvatarEdit from '@components/avatarEdit';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import DsButton from '@/vue/common/DsButton.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsSectionHeader from '@/vue/common/DsSectionHeader.vue';
import DsStack from '@/vue/common/DsStack.vue';
import DsStateBlock from '@/vue/common/DsStateBlock.vue';
import DsTextField from '@/vue/common/DsTextField.vue';
import StandardRadio from '@/vue/common/StandardRadio.vue';
import CommunityAvatarEditor from '@components/vueTabs/CommunityAvatarEditor.vue';
import CommunityPeerRow from '@components/vueTabs/CommunityPeerRow.vue';
import {createCommunityCreateController, validateCommunityTitle} from '@components/vueTabs/communityCreateModel';

const props = defineProps({
  tab: {type: Object, required: true},
  payload: {type: Object, required: true},
  managers: {type: Object, required: true},
  navigation: {type: Object, required: true},
  notify: {type: Function, required: false},
  peersAdapter: {type: Object, required: false},
  avatarEditorFactory: {type: Function, required: false}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const title = ref('');
const mode = ref('all');
const sourceVisibility = ref('visible');
const hasAvatarPreview = ref(false);
const titleInput = ref();
const snapshot = ref({submitting: false, error: undefined});
const modeRadioName = `community-mode-${Math.random().toString(36).slice(2)}`;
let uploadAvatar;
let unsubscribe;

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function notify(key) {
  if(props.notify) {
    props.notify(key);
    return;
  }
  void import('@components/toast').then(({toastNew}) => toastNew({langPackKey: key}));
}

function openVisibility() {
  void props.navigation.openCommunityChatSettings?.({
    peerId: props.payload.peerId,
    initialVisibility: sourceVisibility.value,
    onSave: (next) => sourceVisibility.value = next
  });
}

const createAvatarEditor = props.avatarEditorFactory || ((onChange) => new AvatarEdit(onChange));
const avatarEdit = createAvatarEditor((payload) => {
  uploadAvatar = payload;
  hasAvatarPreview.value = true;
});
const canSubmit = computed(() => validateCommunityTitle(title.value) && !snapshot.value.submitting);

const controller = createCommunityCreateController({
  peerId: props.payload.peerId,
  managers: props.managers,
  isAlive: () => props.tab.middleware(),
  openEditCommunity: (communityId) => props.navigation.openEditCommunity?.(communityId),
  createEditCommunityTab: props.navigation.createEditCommunityTab,
  sliceToEditChat: props.navigation.sliceToEditChat,
  notify,
  onError: (error) => console.error('create community error', error)
});

async function submit() {
  if(!canSubmit.value)
    return;
  await controller.submit(() => ({
    title: title.value,
    visibility: sourceVisibility.value,
    mode: mode.value,
    hasAvatarPreview: hasAvatarPreview.value
  }), () => uploadAvatar);
}

i18nAdapter.subscribe(() => languageVersion.value++, lifecycle);
onMounted(() => {
  unsubscribe = controller.subscribe((next) => snapshot.value = next);
  void nextTick(() => titleInput.value?.focus());
});
onBeforeUnmount(() => {
  unsubscribe?.();
  avatarEdit.clear();
  uploadAvatar = undefined;
  controller.dispose();
  lifecycle.dispose();
});
</script>

<template lang="pug">
DsStack.community-create-tab(gap="sm" data-testid="community-create-tab" :aria-busy="snapshot.submitting")
  .community-create-hero(data-testid="community-create-avatar")
    CommunityAvatarEditor(
      :editor="avatarEdit"
      :has-preview="hasAvatarPreview"
      :middleware="tab.middleware"
      :peer-id="payload.peerId"
      :title="title || t('Community.Title')"
      :upload-label="t('ChatAutomation.EditPhoto')"
    )
  DsSection(variant="card" gap="sm")
    DsTextField(
      ref="titleInput"
      v-model="title"
      input-id="community-name"
      name="community-name"
      :label="t('Community.Name')"
      autocomplete="off"
      :maxlength="128"
      required
      input-test-id="community-create-name"
      :error="title && !validateCommunityTitle(title) ? t('Error.AnError') : ''"
      @input="controller.clearError()"
      @keydown.enter.prevent="submit"
    )
  DsSection(variant="card" :padded="false" gap="xs")
    DsSectionHeader(:title="t('Community.WhoCanAddChats')")
    DsStack.community-create-options(gap="sm" role="radiogroup" :aria-label="t('Community.WhoCanAddChats')")
      .community-create-option(data-testid="community-create-mode-all-row")
        StandardRadio(
          v-model="mode"
          :name="modeRadioName"
          value="all"
          :label="t('Community.AllMembers')"
          :subtitle="t('Community.AllMembersInfo')"
          input-test-id="community-create-mode-all"
        )
      .community-create-option(data-testid="community-create-mode-admins-row")
        StandardRadio(
          v-model="mode"
          :name="modeRadioName"
          value="admins"
          :label="t('Community.OnlyAdmins')"
          :subtitle="t('Community.OnlyAdminsInfo')"
          input-test-id="community-create-mode-admins"
        )
  DsSection(variant="card" :padded="false" gap="xs")
    DsSectionHeader(:title="t('Community.ChatsCount', [1])")
    CommunityPeerRow(
      :peer-id="payload.peerId"
      :middleware="tab.middleware"
      :peers-adapter="peersAdapter"
      data-testid="community-create-source"
      @activate="openVisibility"
    )
  DsStateBlock(
    v-if="snapshot.error"
    kind="error"
    compact
    :message="t('Error.AnError')"
    test-id="community-create-error"
  )
  .community-create-actions
    DsButton(
      variant="primary"
      size="lg"
      full-width
      :disabled="!canSubmit"
      :loading="snapshot.submitting"
      test-id="community-create-submit"
      @click="submit"
    ) {{ t('Community.Create') }}
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
.community-create-tab {
  min-inline-size: 0;
  padding-block-end: max(var(--ds-space-6), env(safe-area-inset-bottom));
}

.community-create-hero {
  padding-block: var(--ds-space-4) var(--ds-space-2);
}

.community-create-options {
  padding: var(--ds-space-2) var(--ds-space-4) var(--ds-space-3);
}

.community-create-actions {
  padding: var(--ds-space-4) clamp(var(--ds-space-4), 4vw, var(--ds-space-6));
}

@media (max-width: bp.$mobile-max) {
  .community-create-actions {
    padding-inline: var(--ds-space-4);
  }
}
</style>
