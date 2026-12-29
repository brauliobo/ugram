<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import AvatarEdit from '@components/avatarEdit';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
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
div.community-create-tab(data-testid="community-create-tab" :aria-busy="snapshot.submitting")
  .community-create-hero(data-testid="community-create-avatar")
    CommunityAvatarEditor(
      :editor="avatarEdit"
      :has-preview="hasAvatarPreview"
      :middleware="tab.middleware"
      :peer-id="payload.peerId"
      :title="title || t('Community.Title')"
      :upload-label="t('ChatAutomation.EditPhoto')"
    )
  section.sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content.community-create-content
        .input-wrapper
          .input-field
            input#community-name.input-field-input(
              ref="titleInput"
              name="community-name"
              type="text"
              autocomplete="off"
              maxlength="128"
              required
              v-model="title"
              data-testid="community-create-name"
              :aria-invalid="!!title && !validateCommunityTitle(title)"
              @input="controller.clearError()"
              @keydown.enter.prevent="submit"
            )
            .input-field-border
            label(for="community-name") {{ t('Community.Name') }}
  section.sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-name {{ t('Community.WhoCanAddChats') }}
      .sidebar-left-section-content.community-create-options(role="radiogroup" :aria-label="t('Community.WhoCanAddChats')")
        label.row.row-clickable.hover-effect.row-with-padding(data-testid="community-create-mode-all-row")
          .row-title-row.row-row
            .row-title
              .radio-field
                input.community-create-radio(
                  type="radio"
                  :name="modeRadioName"
                  value="all"
                  v-model="mode"
                  data-testid="community-create-mode-all"
                )
                .radio-field-main {{ t('Community.AllMembers') }}
          .row-subtitle-row.row-row
            .row-subtitle {{ t('Community.AllMembersInfo') }}
        label.row.row-clickable.hover-effect.row-with-padding(data-testid="community-create-mode-admins-row")
          .row-title-row.row-row
            .row-title
              .radio-field
                input.community-create-radio(
                  type="radio"
                  :name="modeRadioName"
                  value="admins"
                  v-model="mode"
                  data-testid="community-create-mode-admins"
                )
                .radio-field-main {{ t('Community.OnlyAdmins') }}
          .row-subtitle-row.row-row
            .row-subtitle {{ t('Community.OnlyAdminsInfo') }}
  section.sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-name {{ t('Community.ChatsCount', [1]) }}
      .sidebar-left-section-content
        CommunityPeerRow(
          :peer-id="payload.peerId"
          :middleware="tab.middleware"
          :peers-adapter="peersAdapter"
          data-testid="community-create-source"
          @activate="openVisibility"
        )
  p.community-create-error(v-if="snapshot.error" role="alert" data-testid="community-create-error") {{ t('Error.AnError') }}
  .community-create-actions
    button.btn-primary(
      type="button"
      :disabled="!canSubmit"
      data-testid="community-create-submit"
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

.community-create-content,
.community-create-options {
  padding-inline: clamp(var(--ds-space-4), 4vw, var(--ds-space-6));
}

.community-create-radio {
  flex: 0 0 auto;
  margin-inline-end: var(--ds-space-4);
}

.community-create-error {
  margin: var(--ds-space-4) var(--ds-space-6);
  color: var(--danger-color);
}

.community-create-actions {
  padding: var(--ds-space-4) clamp(var(--ds-space-4), 4vw, var(--ds-space-6));
}

.community-create-actions .btn-primary {
  inline-size: 100%;
  min-block-size: var(--ds-space-12);
  border-radius: var(--ds-radius-lg);
}

@media (max-width: bp.$mobile-max) {
  .community-create-content,
  .community-create-options,
  .community-create-actions {
    padding-inline: var(--ds-space-4);
  }

  .community-create-error {
    margin-inline: var(--ds-space-4);
  }
}
</style>
