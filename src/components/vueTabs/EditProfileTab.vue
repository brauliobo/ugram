<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess, subscribeToRootScopeEvent} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import EditProfileAvatar from '@components/vueTabs/EditProfileAvatar.vue';
import SessionPeerTitle from '@components/vueTabs/SessionPeerTitle.vue';
import {
  createEditProfileConnectedBotController,
  createEditProfileController,
  createEditProfileUsernameController,
  createEditProfileUsernamesController,
  isEditProfileDirty,
  loadEditProfileData
} from '@components/vueTabs/editProfileModel';
import getPeerEditableUsername from '@appManagers/utils/peers/getPeerEditableUsername';
import {isUsernameValid} from '@lib/richTextProcessor/validators';
import rootScope from '@lib/rootScope';
import showPickUserPopup from '@components/popups/pickUser';
import showBirthdayPopup, {saveMyBirthday} from '@components/popups/birthday';
import {toastNew} from '@components/toast';
import {trackAvatarUpload} from '@stores/avatarUpload';
import {getHeavyAnimationPromise} from '@hooks/useHeavyAnimationCheck';
import placeCaretAtEnd from '@helpers/dom/placeCaretAtEnd';
import shake from '@helpers/dom/shake';
import DsFab from '@/vue/common/DsFab.vue';
import DsStateBlock from '@/vue/common/DsStateBlock.vue';
import StandardTextarea from '@/vue/common/StandardTextarea.vue';

const FRAGMENT_USERNAME_URL = 'https://fragment.com/username/';
const props = defineProps({
  tab: {type: Object, required: true},
  payload: {type: Object, required: true},
  managers: {type: Object, required: false},
  actions: {type: Object, required: false},
  navigation: {type: Object, required: true},
  confirmUnsaved: {type: Function, required: false},
  eventSource: {type: Object, required: false}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = props.managers ? undefined : createManagerAccess(props.tab.managers);
const managers = props.managers || {
  appUsersManager: managerAccess.get('appUsersManager'),
  appProfileManager: managerAccess.get('appProfileManager'),
  appBusinessManager: managerAccess.get('appBusinessManager'),
  appUsernamesManager: managerAccess.get('appUsernamesManager')
};
const data = shallowRef();
const firstName = ref('');
const lastName = ref('');
const bio = ref('');
const personalChannelId = ref(0);
const initialPersonalChannelId = ref(0);
const hasBirthday = ref(false);
const uploadAvatar = shallowRef();
const isLoading = ref(true);
const loadError = ref(false);
const isSaving = ref(false);
const languageVersion = ref(0);
const usernameSnapshot = ref({value: '', status: 'neutral', changed: false});
const usernamesSnapshot = ref({usernames: []});
const connectedBotSnapshot = ref({loaded: false, failed: false});
const firstNameInput = ref();
const lastNameInput = ref();
const bioInput = ref();
const usernameInput = ref();
const avatar = ref();
let controller;
let usernameController;
let usernamesController;
let connectedBotController;
let unsubscribeUsername;
let unsubscribeUsernames;
let unsubscribeConnectedBot;
let draggedUsername;

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function currentDraft() {
  return {firstName: firstName.value, lastName: lastName.value, bio: bio.value};
}

const personalChannelChanged = computed(() => personalChannelId.value !== initialPersonalChannelId.value);
const isDirty = computed(() => !!data.value && isEditProfileDirty(currentDraft(), data.value, usernameSnapshot.value.changed, personalChannelChanged.value, !!uploadAvatar.value));
const canSave = computed(() => isDirty.value && !isLoading.value && !isSaving.value && !['checking', 'invalid', 'taken'].includes(usernameSnapshot.value.status));
const usernameStatusText = computed(() => {
  switch(usernameSnapshot.value.status) {
    case 'checking': return t('Loading');
    case 'available': return t('EditProfile.Username.Available');
    case 'taken': return t('EditProfile.Username.Taken');
    case 'invalid': return t('EditProfile.Username.Invalid');
    default: return '';
  }
});
const purchaseUsernameUrl = computed(() => usernameSnapshot.value.purchaseUsername ? FRAGMENT_USERNAME_URL + encodeURIComponent(usernameSnapshot.value.purchaseUsername) : '');
const purchaseUsernameText = computed(() => t('Username.Purchase', ['']));

function showError(message, error) {
  console.error(message, error);
  toastNew({langPackKey: 'Error.AnError'});
}

function setUsername(event) {
  usernameController?.setValue(event.target.value);
}

function setAvatar(nextUpload) {
  uploadAvatar.value = nextUpload;
}

function injectedPeerTitle(peerId) {
  return props.actions?.peerTitle?.(peerId);
}

async function addBirthday() {
  if(props.actions?.addBirthday) {
    hasBirthday.value = await props.actions.addBirthday();
    return;
  }
  await showBirthdayPopup({onSave: async(date) => {
    if(await saveMyBirthday(date)) {
      hasBirthday.value = true;
      return true;
    }
    return false;
  }});
}

async function openPersonalChannelPicker() {
  let channelIds;
  try {
    channelIds = await managers.appProfileManager.getAdminedPersonalChannels();
  } catch(error) {
    showError('getAdminedPersonalChannels error:', error);
    return;
  }
  if(!channelIds.length && !personalChannelId.value) {
    toastNew({langPackKey: 'EditProfile.PersonalChannel.NoChannels'});
    return;
  }
  if(props.actions?.pickPersonalChannel) {
    const nextId = await props.actions.pickPersonalChannel({channelIds, current: personalChannelId.value});
    if(nextId !== undefined)
      personalChannelId.value = nextId;
    return;
  }
  const peerIds = channelIds.map((id) => id.toPeerId(true));
  showPickUserPopup({
    titleLangKey: 'EditProfile.PersonalChannel.PickerTitle',
    peerType: ['custom'],
    getMoreCustom: async() => ({result: peerIds, isEnd: true}),
    noSearch: true,
    onSelect: (chosen) => personalChannelId.value = chosen[0].peerId.toChatId(),
    footerButtonProps: personalChannelId.value ? {
      color: 'danger',
      langKey: 'EditProfile.PersonalChannel.Remove',
      callback: () => personalChannelId.value = 0
    } : undefined
  });
}

async function openChatAutomation() {
  if(connectedBotSnapshot.value.failed) {
    await connectedBotController?.load(managers.appBusinessManager.getConnectedBot(true));
    if(!connectedBotSnapshot.value.loaded) {
      toastNew({langPackKey: 'Error.AnError'});
      return;
    }
  }
  if(!connectedBotSnapshot.value.loaded)
    return;
  if(!lifecycle.disposed)
    props.navigation.openChatAutomation(connectedBotSnapshot.value.bot);
}

async function confirmUsernameToggle(item) {
  if(props.actions?.confirmUsernameToggle)
    return props.actions.confirmUsernameToggle(item);
  const {default: confirmationPopup} = await import('@components/confirmationPopup');
  try {
    await confirmationPopup({
      titleLangKey: item.pFlags.active ? 'UsernameDeactivateLink' : 'UsernameActivateLink',
      descriptionLangKey: item.pFlags.active ? 'UsernameDeactivateLinkProfileMessage' : 'UsernameActivateLinkProfileMessage',
      button: {langKey: item.pFlags.active ? 'Hide' : 'Show'}
    });
    return true;
  } catch{
    return false;
  }
}

async function activateUsername(item) {
  if(item.pFlags.editable) {
    placeCaretAtEnd(usernameInput.value, true, true);
    return;
  }
  if(await confirmUsernameToggle(item))
    await usernamesController.toggle(item.username);
}

function reorderUsername(item, offset) {
  void usernamesController.reorder(item.username, offset);
}

function startUsernameDrag(item) {
  draggedUsername = item.username;
}

function dropUsername(item) {
  if(!draggedUsername || draggedUsername === item.username)
    return;
  const active = usernamesSnapshot.value.usernames.filter((candidate) => candidate.pFlags.active);
  const from = active.findIndex((candidate) => candidate.username === draggedUsername);
  const to = active.findIndex((candidate) => candidate.username === item.username);
  draggedUsername = undefined;
  if(from >= 0 && to >= 0)
    void usernamesController.reorder(active[from].username, to - from);
}

async function showUsernamesError(error) {
  if(error?.type === 'USERNAMES_ACTIVE_TOO_MUCH') {
    const {default: confirmationPopup} = await import('@components/confirmationPopup');
    void confirmationPopup({
      titleLangKey: 'UsernameActivateErrorTitle',
      descriptionLangKey: 'UsernameActivateErrorMessage',
      button: {langKey: 'OK', isCancel: true}
    }).catch(() => {});
    return;
  }
  showError('edit profile usernames error', error);
}

async function save() {
  if(!controller || !data.value || !canSave.value)
    return;
  isSaving.value = true;
  try {
    await controller.save({
      draft: currentDraft(),
      username: usernameSnapshot.value.value,
      usernameChanged: usernameSnapshot.value.changed,
      personalChannelId: personalChannelId.value,
      uploadAvatar: uploadAvatar.value
    });
  } finally {
    isSaving.value = false;
  }
}

async function confirmClose() {
  if(!isDirty.value)
    return;
  if(props.confirmUnsaved)
    return props.confirmUnsaved();
  const {default: confirmationPopup} = await import('@components/confirmationPopup');
  const saveButton = {langKey: 'Save'};
  try {
    await confirmationPopup({
      titleLangKey: 'UnsavedChanges',
      descriptionLangKey: 'UnsavedChangesDescription',
      button: saveButton,
      buttons: [saveButton, {isCancel: true, langKey: 'Discard'}],
      rejectWithReason: true
    });
  } catch(reason) {
    if(reason === 'closed')
      throw new Error();
    return;
  }
  await save();
  return true;
}

function focusRequestedField() {
  const focusOn = props.payload.focusOn;
  if(!focusOn)
    return;
  void getHeavyAnimationPromise().then(() => {
    const target = {
      'first-name': firstNameInput.value,
      'last-name': lastNameInput.value,
      username: usernameInput.value,
      bio: bioInput.value?.textareaEl
    }[focusOn];
    if(target)
      placeCaretAtEnd(target);
    else if(focusOn === 'set-photo' && avatar.value)
      shake(avatar.value.$el);
  });
}

function initializeUsernames(user) {
  usernameController = createEditProfileUsernameController({
    original: getPeerEditableUsername(user) || '',
    checkUsername: (value) => managers.appUsersManager.checkUsername(value),
    isValid: isUsernameValid,
    delay: props.actions?.usernameCheckDelay
  });
  unsubscribeUsername = usernameController.subscribe((snapshot) => usernameSnapshot.value = snapshot);
  usernamesController = createEditProfileUsernamesController({
    usernames: user.usernames,
    toggleUsername: ({username, active}) => managers.appUsernamesManager.toggleUsername({peerId: rootScope.myId, username, active}),
    reorderUsernames: (order) => managers.appUsernamesManager.reorderUsernames({peerId: rootScope.myId, order}),
    onError: (error) => void showUsernamesError(error)
  });
  unsubscribeUsernames = usernamesController.subscribe((snapshot) => usernamesSnapshot.value = snapshot);
}

async function initialize() {
  isLoading.value = true;
  loadError.value = false;
  const loaded = await loadEditProfileData(props.payload);
  if(lifecycle.disposed)
    return;
  data.value = loaded;
  firstName.value = loaded.user.first_name || '';
  lastName.value = loaded.user.last_name || '';
  bio.value = loaded.userFull.about || '';
  initialPersonalChannelId.value = loaded.userFull.personal_channel_id ? loaded.userFull.personal_channel_id.toChatId() : 0;
  personalChannelId.value = initialPersonalChannelId.value;
  hasBirthday.value = !!loaded.userFull.birthday;
  initializeUsernames(loaded.user);
  controller = createEditProfileController({
    data: loaded,
    managers,
    initialPersonalChannelId: initialPersonalChannelId.value,
    close: () => props.tab.close(),
    onAvatarUpload: ({file, video}) => trackAvatarUpload(rootScope.myId, {file, video}),
    onError: (error) => showError('edit profile error', error)
  });
  isLoading.value = false;
  await nextTick();
  focusRequestedField();
}

function startInitialize() {
  void initialize().catch((error) => {
    if(lifecycle.disposed)
      return;
    isLoading.value = false;
    loadError.value = true;
    showError('load edit profile error', error);
  });
}

i18nAdapter.subscribe(() => languageVersion.value++, lifecycle);
onMounted(() => {
  props.tab.container.classList.add('edit-profile-container');
  connectedBotController = createEditProfileConnectedBotController(props.payload.connectedBot);
  unsubscribeConnectedBot = connectedBotController.subscribe((snapshot) => connectedBotSnapshot.value = snapshot);
  subscribeToRootScopeEvent('chat_automation_update', (bot) => connectedBotController?.update(bot), lifecycle, props.eventSource);
  subscribeToRootScopeEvent('peer_title_edit', async({peerId}) => {
    if(peerId !== rootScope.myId || !usernamesController)
      return;
    const user = await managers.appUsersManager.getSelf();
    if(!lifecycle.disposed)
      usernamesController.replace(user.usernames);
  }, lifecycle, props.eventSource);
  props.tab.setConfirmationGuard(confirmClose);
  startInitialize();
});
onBeforeUnmount(() => {
  props.tab.setConfirmationGuard();
  unsubscribeUsername?.();
  unsubscribeUsernames?.();
  unsubscribeConnectedBot?.();
  usernameController?.dispose();
  usernamesController?.dispose();
  connectedBotController?.dispose();
  controller?.dispose();
  props.tab.container.classList.remove('edit-profile-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.edit-profile-tab(data-testid="edit-profile-tab" :data-ready="data ? 'true' : 'false'" :aria-busy="isLoading || isSaving")
  template(v-if="data")
    section.sidebar-left-section-container
      .sidebar-left-section
        .sidebar-left-section-content
          EditProfileAvatar(ref="avatar" :middleware="tab.middlewareHelper" :peer-id="rootScope.myId" :initials="actions?.avatarInitials" :select-avatar="actions?.selectAvatar" :upload-label="t('ChatAutomation.EditPhoto')" @change="setAvatar" @error="showError('edit profile avatar error', $event)")
          .input-wrapper
            .input-field
              input#edit-profile-first-name.input-field-input(ref="firstNameInput" type="text" autocomplete="given-name" maxlength="70" data-testid="edit-profile-first-name" v-model="firstName")
              .input-field-border
              label(for="edit-profile-first-name") {{ t('EditProfile.FirstNameLabel') }}
            .input-field
              input#edit-profile-last-name.input-field-input(ref="lastNameInput" type="text" autocomplete="family-name" maxlength="64" data-testid="edit-profile-last-name" v-model="lastName")
              .input-field-border
              label(for="edit-profile-last-name") {{ t('Login.Register.LastName.Placeholder') }}
            StandardTextarea(
              ref="bioInput"
              input-id="edit-profile-bio"
              autocomplete="off"
              :rows="2"
              :maxlength="data.bioMaxLength"
              :label="t('EditProfile.BioLabel')"
              input-test-id="edit-profile-bio"
              v-model="bio"
            )
          button.row.row-clickable.hover-effect.row-with-padding.row-with-icon.no-subtitle(v-if="!hasBirthday" type="button" data-testid="edit-profile-birthday" @click="addBirthday")
            span.tgico.row-icon.gift(aria-hidden="true") {{ getIconContent('gift') }}
            .row-title-row.row-row
              .row-title {{ t('EditProfile.AddBirthdayRow') }}
    section.sidebar-left-section-container
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('EditAccount.Username') }}
          .input-field(:class="{error: usernameSnapshot.status === 'invalid' || usernameSnapshot.status === 'taken', valid: usernameSnapshot.status === 'available'}")
            input#edit-profile-username.input-field-input(ref="usernameInput" type="text" autocomplete="off" data-testid="edit-profile-username" :value="usernameSnapshot.value" :aria-invalid="usernameSnapshot.status === 'invalid' || usernameSnapshot.status === 'taken'" :aria-describedby="usernameStatusText ? 'edit-profile-username-status' : undefined" @input="setUsername" @blur="usernameController.checkNow()")
            .input-field-border
            label(for="edit-profile-username") {{ t('EditProfile.Username.Label') }}
          #edit-profile-username-status.input-field-subtitle(v-if="usernameStatusText" aria-live="polite" data-testid="edit-profile-username-status") {{ usernameStatusText }}
        .sidebar-left-section-caption.sidebar-left-section-content
          a.username-purchase-help(v-if="purchaseUsernameUrl" :href="purchaseUsernameUrl" target="_blank" rel="noopener noreferrer" data-testid="edit-profile-purchase-username") {{ purchaseUsernameText }}
          p {{ t('UsernameHelp') }}
    section.sidebar-left-section-container(v-if="usernamesSnapshot.usernames.length" data-testid="edit-profile-usernames")
      .sidebar-left-section
        .sidebar-left-h2.sidebar-left-section-name {{ t('UsernamesProfileHeader') }}
        .sidebar-left-section-content.edit-profile-usernames(role="list")
          .row.row-with-padding.row-with-icon.edit-profile-username-row(v-for="(item, index) in usernamesSnapshot.usernames" :key="item.username" role="listitem" :data-active="item.pFlags.active ? 'true' : 'false'" :draggable="item.pFlags.active && !item.pFlags.editable" @dragstart="startUsernameDrag(item)" @dragover.prevent @drop="dropUsername(item)")
            button.edit-profile-username-main.row-clickable.hover-effect(type="button" :disabled="usernamesSnapshot.busyUsername === item.username" :data-testid="`edit-profile-username-${item.username}`" @click="activateUsername(item)")
              span.tgico.row-icon.limit_link(aria-hidden="true") {{ getIconContent('limit_link') }}
              .row-title-row.row-row
                .row-title @{{ item.username }}
                .row-title.row-title-right.row-title-right-secondary {{ t(item.pFlags.editable ? 'UsernameLinkEditable' : item.pFlags.active ? 'UsernameLinkActive' : 'UsernameLinkInactive') }}
            .edit-profile-username-order(v-if="item.pFlags.active && !item.pFlags.editable")
              button.btn-icon(type="button" :disabled="index === 0 || !!usernamesSnapshot.busyUsername" :aria-label="`↑ @${item.username}`" :data-testid="`edit-profile-username-up-${item.username}`" @click="reorderUsername(item, -1)") ↑
              button.btn-icon(type="button" :disabled="index === usernamesSnapshot.usernames.length - 1 || !!usernamesSnapshot.busyUsername" :aria-label="`↓ @${item.username}`" :data-testid="`edit-profile-username-down-${item.username}`" @click="reorderUsername(item, 1)") ↓
        .sidebar-left-section-caption.sidebar-left-section-content {{ t('UsernamesProfileHelp') }}
    section.sidebar-left-section-container
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('EditProfile.PersonalChannel.Title') }}
          .sidebar-left-section-caption {{ t('EditProfile.PersonalChannel.Description') }}
          button.row.row-clickable.hover-effect.row-with-padding.row-with-icon.no-subtitle(type="button" data-testid="edit-profile-personal-channel" @click="openPersonalChannelPicker")
            span.tgico.row-icon.newchannel(aria-hidden="true") {{ getIconContent('newchannel') }}
            .row-title-row.row-row
              .row-title(v-if="personalChannelId")
                span(v-if="actions?.peerTitle") {{ injectedPeerTitle(personalChannelId.toPeerId(true)) }}
                SessionPeerTitle(v-else :peer-id="personalChannelId.toPeerId(true)")
              .row-title(v-else) {{ t('EditProfile.PersonalChannel.Label') }}
              span.row-title.row-title-right.row-title-right-secondary(v-if="!personalChannelId") {{ t('EditProfile.PersonalChannel.Add') }}
    section.sidebar-left-section-container
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('ChatAutomation.Title') }}
          .sidebar-left-section-caption {{ t('ChatAutomation.ProfileDescription') }}
          button.row.row-clickable.hover-effect.row-with-padding.row-with-icon.no-subtitle(type="button" :disabled="!connectedBotSnapshot.loaded && !connectedBotSnapshot.failed" data-testid="edit-profile-chat-automation" @click="openChatAutomation")
            span.tgico.row-icon.bots(aria-hidden="true") {{ getIconContent('bots') }}
            .row-title-row.row-row
              .row-title(v-if="connectedBotSnapshot.bot")
                span(v-if="actions?.peerTitle") {{ injectedPeerTitle(connectedBotSnapshot.bot.bot_id.toPeerId(false)) }}
                SessionPeerTitle(v-else :peer-id="connectedBotSnapshot.bot.bot_id.toPeerId(false)")
              .row-title(v-else) {{ t('ChatAutomation.ProfileLabel') }}
              span.row-title.row-title-right.primary(v-if="!connectedBotSnapshot.bot") {{ connectedBotSnapshot.failed ? t('ChatAutomation.LoadFailed') : connectedBotSnapshot.loaded ? t('ChatAutomation.Off') : t('Loading') }}
  DsStateBlock(
    v-else-if="loadError"
    kind="error"
    :message="t('Error.AnError')"
    :action-label="t('Retry')"
    action-test-id="edit-profile-retry"
    test-id="edit-profile-error"
    compact
    @action="startInitialize"
  )
  DsStateBlock(
    v-else
    kind="loading"
    :message="t('Loading')"
    compact
  )
  Teleport(:to="props.tab.content")
    DsFab.edit-profile-save(
      v-if="canSave"
      icon="check"
      :aria-label="t('Save')"
      :busy="isSaving"
      test-id="edit-profile-save"
      @click="save"
    )
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
.edit-profile-usernames,
.edit-profile-username-row,
.edit-profile-username-main {
  min-width: 0;
}

.edit-profile-username-row,
.edit-profile-username-main,
.edit-profile-username-order {
  display: flex;
  align-items: center;
}

.edit-profile-username-main {
  flex: 1;
  border: 0;
  background: transparent;
  text-align: start;
}

.edit-profile-username-order {
  gap: var(--ds-space-1);
}

.edit-profile-username-order .btn-icon {
  width: var(--ds-space-9);
  height: var(--ds-space-9);
}

.sidebar-left-section-caption p {
  margin: 0;
  white-space: pre-line;
}

.username-purchase-help {
  display: block;
  margin-block-end: var(--ds-space-3);
}

@media (max-width: bp.$mobile-max) {
  .edit-profile-username-row {
    padding-inline-end: var(--ds-space-2);
  }
}
</style>
