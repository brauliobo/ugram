<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import verifyBotPeer from '@components/vueTabs/verifyBotPeer';
import EditBotAffiliate from '@components/vueTabs/EditBotAffiliate.vue';
import EditBotAvatar from '@components/vueTabs/EditBotAvatar.vue';
import EditBotCommunitySection from '@components/vueTabs/EditBotCommunitySection.vue';
import EditBotUsernames from '@components/vueTabs/EditBotUsernames.vue';
import {createEditBotActions} from '@components/vueTabs/editBotActions';
import {
  createEditBotController,
  createEditBotUsernameController,
  isEditBotDirty,
  loadEditBotData
} from '@components/vueTabs/editBotModel';
import {ObjectURLScope} from '@helpers/objectUrl';
import wrapUrl from '@lib/richTextProcessor/wrapUrl';
import Fab from '@/vue/common/buttons/Fab.vue';
import Icon from '@/vue/common/display/Icon.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import Textarea from '@/vue/common/inputs/Textarea.vue';
import backend from '@backend';

const props = defineProps({
  actions: {type: Object, required: false},
  navigation: {type: Object, required: false},
  payload: {type: Object, required: true},
  tab: {type: Object, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const objectURLs = new ObjectURLScope();
const actions = props.actions || createEditBotActions(props.navigation);
const middleware = props.tab.middleware || props.tab.middlewareHelper.get();
const data = shallowRef();
const firstName = ref('');
const about = ref('');
const username = ref('');
const usernameSnapshot = ref({status: 'neutral', canChange: false});
const avatarPreviewUrl = ref('');
const isLoading = ref(true);
const isSaving = ref(false);
const loadError = ref(false);
const languageVersion = ref(0);
const usernameInput = shallowRef();
const usernamesSection = shallowRef();
let uploadAvatar;
let controller;
let usernameController;

const botFatherButtons = [
  {suffix: 'intro', icon: 'info', text: 'EditBot.Buttons.Intro'},
  {suffix: 'commands', icon: 'botcom', text: 'EditBot.Buttons.Commands'},
  {icon: 'bots', text: 'EditBot.Buttons.Settings'}
];

function t(key) {
  languageVersion.value;
  return i18n.t(key);
}

function currentDraft() {
  return {firstName: firstName.value, about: about.value};
}

const isDirty = computed(() => !!data.value && isEditBotDirty(
  currentDraft(),
  data.value,
  usernameSnapshot.value.canChange,
  !!uploadAvatar
));
const canSave = computed(() => isDirty.value && !isLoading.value && !isSaving.value);
const usernameStatusKey = computed(() => ({
  available: 'EditProfile.Username.Available',
  invalid: 'EditProfile.Username.Invalid',
  purchasable: 'EditProfile.Username.Taken',
  taken: 'EditProfile.Username.Taken'
})[usernameSnapshot.value.status]);
const usernameInvalid = computed(() => ['invalid', 'purchasable', 'taken'].includes(usernameSnapshot.value.status));
const purchaseUrl = computed(() => `https://fragment.com/username/${username.value}`);

function botFatherLink(suffix) {
  return wrapUrl(`t.me/botfather?start=${backend.model.peer.editableUsername(data.value.user) || ''}${suffix ? `-${suffix}` : ''}`);
}

function openBotFather(event, suffix) {
  const link = botFatherLink(suffix);
  actions.openBotFather(link, event.currentTarget);
}

function setUsername(event) {
  username.value = event.target.value;
  usernameController.setValue(username.value);
}

function focusUsername() {
  usernameInput.value?.focus();
}

function pickAvatar() {
  actions.pickAvatar({
    onSelected: (selection) => {
      if(lifecycle.disposed) return;
      if(avatarPreviewUrl.value) objectURLs.release(avatarPreviewUrl.value);
      avatarPreviewUrl.value = objectURLs.create(selection.previewBlob);
      uploadAvatar = selection.uploadAvatar;
    },
    onError: (error) => {
      if(lifecycle.disposed) return;
      console.error('edit bot avatar error', error);
      actions.notify('Error.AnError');
    }
  });
}

async function load() {
  isLoading.value = true;
  loadError.value = false;
  try {
    const loaded = await loadEditBotData(props.payload);
    if(lifecycle.disposed) return;
    data.value = loaded;
    firstName.value = backend.model.peer.firstName(loaded.user);
    about.value = loaded.botInfo.about || '';
    username.value = backend.model.peer.editableUsername(loaded.user) || '';
    usernameController = createEditBotUsernameController({
      originalValue: username.value,
      checkUsername: (value) => backend.usernames.check({username: value}),
      debounceMs: props.payload.usernameDebounceMs
    });
    lifecycle.onDispose(usernameController.subscribe((snapshot) => usernameSnapshot.value = snapshot));
    controller = createEditBotController({
      data: loaded,
      close: props.tab.close,
      onError: (error) => {
        console.error('edit bot save error', error);
        actions.notify('Error.AnError');
      }
    });
  } catch(error) {
    if(lifecycle.disposed) return;
    console.error('load edit bot error', error);
    loadError.value = true;
  } finally {
    if(!lifecycle.disposed) isLoading.value = false;
  }
}

async function save() {
  if(!controller || !canSave.value) return;
  isSaving.value = true;
  try {
    await controller.save({
      draft: currentDraft(),
      username: username.value,
      usernameChanged: usernameSnapshot.value.canChange,
      uploadAvatar
    });
  } finally {
    isSaving.value = false;
  }
}

i18n.subscribe(() => languageVersion.value++, lifecycle);
watch(isDirty, (dirty) => props.tab.setConfirmationGuard(dirty), {immediate: true});
onMounted(() => {
  props.tab.container.classList.add('edit-profile-container');
  void load();
});
onBeforeUnmount(() => {
  props.tab.setConfirmationGuard(false);
  props.tab.container.classList.remove('edit-profile-container');
  usernamesSection.value?.dispose();
  usernameController?.dispose();
  controller?.dispose();
  objectURLs.dispose();
  uploadAvatar = undefined;
  lifecycle.dispose();
});
</script>

<template lang="pug">
.edit-bot-tab(
  data-testid="edit-bot-tab"
  :data-ready="data ? 'true' : 'false'"
  :aria-busy="isLoading || isSaving"
)
  template(v-if="data")
    section.sidebar-left-section-container.edit-bot-identity
      .sidebar-left-section
        .sidebar-left-section-content
          EditBotAvatar(
            :peer-id="data.peerId"
            :middleware="middleware"
            :preview-url="avatarPreviewUrl"
            :disabled="isSaving"
            :upload-label="t('ChatAutomation.EditPhoto')"
            @pick="pickAvatar"
          )
          .input-wrapper
            .input-field
              input#edit-bot-name.input-field-input(
                type="text"
                name="first-name"
                autocomplete="off"
                maxlength="70"
                data-testid="edit-bot-name"
                v-model="firstName"
              )
              .input-field-border
              label(for="edit-bot-name") {{ t('EditProfile.FirstNameLabel') }}
            Textarea(
              input-id="edit-bot-about"
              name="bio"
              autocomplete="off"
              :rows="2"
              :maxlength="data.bioMaxLength"
              :label="t('DescriptionPlaceholder')"
              input-test-id="edit-bot-about"
              v-model="about"
            )
    section.sidebar-left-section-container
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-section-caption {{ t('EditBot.Buttons.Caption') }}
          button.btn-primary.btn-transparent(
            v-for="action in botFatherButtons"
            :key="action.text"
            type="button"
            :data-testid="`edit-bot-botfather-${action.suffix || 'settings'}`"
            @click="openBotFather($event, action.suffix)"
          )
            Icon.button-icon(:name="action.icon" size="lg")
            | {{ t(action.text) }}
          button.btn-primary.btn-transparent(
            v-if="backend.supports('bots') && data.verifier && backend.model.peer.isBotCanEdit(data.user)"
            type="button" @click="verifyBotPeer(data)"
          )
            Icon.button-icon(name="check" size="lg")
            | {{ t('BotVerify.Title') }}
    EditBotAffiliate(
      v-if="data.affiliateSetup && backend.model.peer.isBotCanEdit(data.user)"
      :bot-id="data.botId"
    )
    EditBotCommunitySection(
      v-if="backend.model.peer.isBot(data.user) && backend.model.peer.isBotCanEdit(data.user)"
      :data="data"
      :actions="actions"
      :middleware="middleware"
    )
    section.sidebar-left-section-container
      .sidebar-left-section
        .sidebar-left-section-name {{ t('EditAccount.Username') }}
        .sidebar-left-section-content
          .input-wrapper
            .input-field(:class="{error: usernameInvalid, valid: usernameSnapshot.status === 'available'}")
              input#edit-bot-username.input-field-input(
                ref="usernameInput"
                type="text"
                name="username"
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
                data-testid="edit-bot-username"
                :value="username"
                :aria-invalid="usernameInvalid"
                :aria-describedby="usernameStatusKey ? 'edit-bot-username-status' : undefined"
                @input="setUsername"
              )
              .input-field-border
              label(for="edit-bot-username") {{ t('Username') }}
            .input-field-status#edit-bot-username-status(v-if="usernameStatusKey" aria-live="polite") {{ t(usernameStatusKey) }}
        .sidebar-left-section-caption.sidebar-left-section-content
          span {{ t('EditBot.Username.Caption') }}
          a.username-purchase-help(
            v-if="usernameSnapshot.status === 'purchasable'"
            :href="purchaseUrl"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="edit-bot-purchase-username"
          ) {{ t('Username.Purchase') }}
    EditBotUsernames(
      ref="usernamesSection"
      :user="data.user"
      :peer-id="data.peerId"
      :actions="actions"
      @focus-main="focusUsername"
    )
  .sidebar-left-section-container(v-else-if="loadError")
    .sidebar-left-section
      .sidebar-left-section-content
        StateBlock(
          kind="error"
          :message="t('Error.AnError')"
          :action-label="t('Community.Retry')"
          action-test-id="edit-bot-retry"
          test-id="edit-bot-error"
          compact
          @action="load"
        )
  StateBlock(
    v-else=""
    kind="loading"
    :message="t('Loading')"
    compact
  )
  Teleport(:to="tab.content")
    Fab.edit-bot-save(
      v-if="isDirty"
      icon="check"
      :aria-label="t('Save')"
      :disabled="!canSave"
      :busy="isSaving"
      test-id="edit-bot-save"
      @click="save"
    )
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
.edit-bot-tab {
  min-width: 0;
  padding-block-end: max(var(--ds-space-4), env(safe-area-inset-bottom));
}

.input-field-status {
  min-height: var(--ds-space-5);
  padding-inline: var(--ds-space-3);
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
}

.input-field.error + .input-field-status {
  color: var(--danger-color);
}

.username-purchase-help {
  display: block;
  margin-block-start: var(--ds-space-2);
}

@media (min-width: bp.$mobile-max) and (max-width: bp.$tablet-lg) {
  .edit-bot-tab {
    max-width: var(--ds-size-696);
    margin-inline: auto;
  }
}

@media (max-width: bp.$mobile-below) {
  .edit-bot-tab :deep(.sidebar-left-section-content) {
    padding-inline: max(var(--ds-space-4), env(safe-area-inset-left));
  }
}
</style>
