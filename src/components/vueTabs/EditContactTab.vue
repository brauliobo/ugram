<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import {getIconContent} from '@components/icon';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import StandardTextarea from '@/vue/common/StandardTextarea.vue';
import DsSwitch from '@/vue/common/DsSwitch.vue';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess, subscribeToRootScopeEvent} from '@/vue/adapters';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import formatUserPhone from '@components/wrappers/formatUserPhone';
import {createEditContactActions} from '@components/vueTabs/editContactActions';
import {
  createContactNote,
  createEditContactController,
  isEditContactDirty,
  loadEditContactData,
  shouldSharePhone,
  validateEditContactDraft
} from '@components/vueTabs/editContactModel';

const props = defineProps({
  actions: {type: Object, required: false},
  avatarControllerFactory: {type: Function, required: false},
  eventSource: {type: Object, required: false},
  managers: {type: Object, required: false},
  payload: {type: Number, required: true},
  tab: {type: Object, required: true}
});
const managerAccess = props.managers ? undefined : createManagerAccess(props.tab.managers);
const managers = props.managers || {
  usersManager: managerAccess.get('appUsersManager'),
  privacyManager: managerAccess.get('appPrivacyManager'),
  profileManager: managerAccess.get('appProfileManager'),
  notificationsManager: managerAccess.get('appNotificationsManager'),
  messagesManager: managerAccess.get('appMessagesManager')
};
const actions = props.actions || createEditContactActions({managers});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const data = shallowRef();
const firstName = ref('');
const lastName = ref('');
const noteText = ref('');
const sharePhone = ref(true);
const formattedPhone = ref('');
const notificationsEnabled = ref(true);
const isLoading = ref(true);
const isSaving = ref(false);
const isPhotoBusy = ref(false);
const loadError = ref(false);
const languageVersion = ref(0);
const firstNameInput = shallowRef();
let controller;

const middleware = props.tab.middleware || props.tab.middlewareHelper.get();

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function currentDraft() {
  return {
    firstName: firstName.value,
    lastName: lastName.value,
    note: createContactNote(noteText.value, data.value?.fullUser?.note),
    sharePhone: sharePhone.value
  };
}

const validation = computed(() => validateEditContactDraft(currentDraft()));
const isDirty = computed(() => !!data.value && isEditContactDirty(currentDraft(), data.value));
const canSave = computed(() => isDirty.value && validation.value.valid && !isLoading.value && !isSaving.value);
const isNew = computed(() => !!data.value?.isNew);
const hasPersonalPhoto = computed(() => !!data.value?.fullUser?.personal_photo);
const profileName = computed(() => [data.value?.user?.first_name, data.value?.user?.last_name].filter(Boolean).join(' '));
const phoneTitle = computed(() => data.value?.user.phone ? formattedPhone.value || data.value.user.phone : t('MobileHidden'));
const phoneVisible = computed(() => !!data.value?.user.phone);

function setTitle() {
  if(data.value)
    props.tab.title.replaceChildren(document.createTextNode(t(data.value.isNew ? 'AddContactTitle' : 'Edit')));
}

function showError(message, error) {
  console.error(message, error);
  actions.notify('Error.AnError');
}

async function refreshProfile() {
  if(!controller || !data.value)
    return;
  const fullUser = await controller.refreshProfile();
  if(fullUser && !lifecycle.disposed)
    data.value = {...data.value, fullUser};
}

function pickPhoto(suggest) {
  if(!data.value || isPhotoBusy.value)
    return;
  actions.pickPhoto({
    userId: data.value.userId,
    suggest,
    onStart: () => isPhotoBusy.value = true,
    onUploaded: async() => {
      await refreshProfile();
      if(!lifecycle.disposed) {
        actions.notify(suggest ? 'UserInfo.PhotoSuggestedToast' : 'UserInfo.PhotoSetToast', [profileName.value]);
      }
    },
    onError: (error) => showError('edit contact photo error', error),
    onFinish: () => {
      if(!lifecycle.disposed)
        isPhotoBusy.value = false;
    }
  });
}

async function resetPhoto() {
  if(!data.value || !await actions.confirmResetPhoto())
    return;
  isPhotoBusy.value = true;
  try {
    await managers.profileManager.uploadContactProfilePhoto({userId: data.value.userId, save: true});
    await refreshProfile();
    if(!lifecycle.disposed)
      actions.notify('UserInfo.PhotoResetToast');
  } catch(error) {
    showError('reset contact photo error', error);
  } finally {
    if(!lifecycle.disposed)
      isPhotoBusy.value = false;
  }
}

async function suggestBirthday() {
  if(!data.value)
    return;
  try {
    await actions.suggestBirthday({peerId: props.payload, userId: data.value.userId});
  } catch(error) {
    showError('suggest contact birthday error', error);
  }
}

async function deleteContact() {
  if(!controller || !await actions.confirmDelete())
    return;
  isSaving.value = true;
  try {
    await controller.deleteContact();
  } finally {
    if(!lifecycle.disposed)
      isSaving.value = false;
  }
}

async function save() {
  if(!controller || !data.value || !canSave.value) {
    if(!validation.value.valid)
      firstNameInput.value?.focus();
    return;
  }
  isSaving.value = true;
  try {
    await controller.save(currentDraft(), data.value);
  } finally {
    if(!lifecycle.disposed)
      isSaving.value = false;
  }
}

async function onNotificationsChange(checked) {
  notificationsEnabled.value = checked;
  if(!await controller?.toggleNotifications() && !lifecycle.disposed)
    notificationsEnabled.value = !checked;
}

function onSharePhoneChange(checked) {
  sharePhone.value = checked;
}

async function initialize() {
  isLoading.value = true;
  loadError.value = false;
  try {
    const loaded = await loadEditContactData(props.payload, managers);
    if(lifecycle.disposed)
      return;
    data.value = loaded;
    firstName.value = loaded.user.first_name || '';
    lastName.value = loaded.user.last_name || '';
    noteText.value = loaded.fullUser?.note?.text || '';
    formattedPhone.value = loaded.user.phone ? formatUserPhone(loaded.user.phone) : '';
    sharePhone.value = true;
    notificationsEnabled.value = loaded.notificationsEnabled;
    controller = createEditContactController({
      managers,
      data: loaded,
      close: () => props.tab.close(),
      onError: (error) => showError('edit contact action error', error)
    });
    setTitle();
    await nextTick();
    firstNameInput.value?.focus();
  } catch(error) {
    if(lifecycle.disposed)
      return;
    loadError.value = true;
    showError('load edit contact error', error);
  } finally {
    if(!lifecycle.disposed)
      isLoading.value = false;
  }
}

function onKeydown(event) {
  if(event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    void save();
  }
}

i18n.subscribe(() => {
  languageVersion.value++;
  setTitle();
}, lifecycle);
watch(isDirty, (dirty) => props.tab.setConfirmationGuard(dirty), {immediate: true});
onMounted(() => {
  props.tab.container.classList.add('edit-peer-container', 'edit-contact-container');
  subscribeToRootScopeEvent('notify_settings', async(update) => {
    if(!data.value || update.peer?._ !== 'notifyPeer' || getPeerId(update.peer.peer) !== props.payload)
      return;
    notificationsEnabled.value = !await managers.notificationsManager.isMuted(update.notify_settings);
  }, lifecycle, props.eventSource);
  subscribeToRootScopeEvent('peer_title_edit', async({peerId}) => {
    if(peerId !== props.payload || !controller)
      return;
    const user = await controller.refreshUser();
    if(user && !lifecycle.disposed)
      data.value = {...data.value, user};
  }, lifecycle, props.eventSource);
  void initialize();
});
onBeforeUnmount(() => {
  props.tab.setConfirmationGuard(false);
  controller?.dispose();
  props.tab.container.classList.remove('edit-peer-container', 'edit-contact-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
.edit-contact-tab(
  data-testid="edit-contact-tab"
  :data-ready="data ? 'true' : 'false'"
  :aria-busy="isLoading || isSaving"
  @keydown="onKeydown"
)
  template(v-if="data")
    section.edit-contact-profile(aria-labelledby="edit-contact-profile-name")
      SessionAvatar(
        :controller-factory="avatarControllerFactory"
        :peer-id="payload"
        :size="120"
        :middleware="middleware"
      )
      #edit-contact-profile-name.profile-name {{ profileName }}
      .profile-subtitle {{ t('EditContact.OriginalName') }}
    section.sidebar-left-section-container
      .sidebar-left-section
        .sidebar-left-section-content
          .input-wrapper
            .input-field(:class="{error: !validation.valid && !firstName}")
              input#edit-contact-first-name.input-field-input(
                ref="firstNameInput"
                type="text"
                maxlength="70"
                required
                autocomplete="off"
                data-testid="edit-contact-first-name"
                :aria-invalid="!validation.valid"
                v-model="firstName"
              )
              .input-field-border
              label(for="edit-contact-first-name") {{ t('FirstName') }}
            .input-field
              input#edit-contact-last-name.input-field-input(
                type="text"
                maxlength="70"
                autocomplete="off"
                data-testid="edit-contact-last-name"
                v-model="lastName"
              )
              .input-field-border
              label(for="edit-contact-last-name") {{ t('LastName') }}
            .edit-contact-note-field
              StandardTextarea(
                variant="underline"
                input-id="edit-contact-note"
                input-test-id="edit-contact-note"
                :rows="2"
                :maxlength="128"
                :label="t('ContactNoteRow')"
                :show-counter="true"
                v-model="noteText"
              )
          .row.no-subtitle.row-with-padding(v-if="!isNew" data-testid="edit-contact-notifications")
            .row-title-row.row-row
              .row-title {{ t('Notifications') }}
              .row-title.row-title-right
                DsSwitch(
                  :checked="notificationsEnabled"
                  :aria-label="t('Notifications')"
                  test-id="edit-contact-notifications-switch"
                  @change="onNotificationsChange"
                )
          button.row.row-clickable.hover-effect.row-with-padding.row-with-icon.edit-contact-row-button(
            v-if="!isNew && !data.fullUser?.birthday"
            type="button"
            data-testid="edit-contact-birthday"
            @click="suggestBirthday"
          )
            span.row-icon.tgico(aria-hidden="true") {{ getIconContent('gift') }}
            .row-title-row.row-row
              .row-title {{ t('SuggestBirthdayRow') }}
          .row.row-with-padding.row-with-icon(v-if="isNew" data-testid="edit-contact-phone")
            span.row-icon.tgico(aria-hidden="true") {{ getIconContent('phone') }}
            .row-title-row.row-row
              .row-title {{ phoneTitle }}
              .row-subtitle {{ phoneVisible ? t('Phone') : t('MobileHiddenExceptionInfo', [profileName]) }}
    template(v-if="!isNew")
      section.sidebar-left-section-container(data-testid="edit-contact-photo-section")
        .sidebar-left-section
          .sidebar-left-section-content
            .sidebar-left-section-caption {{ t('UserInfo.CustomPhotoHelp') }}
            button.btn-primary.btn-transparent(
              type="button"
              data-testid="edit-contact-set-photo"
              :disabled="isPhotoBusy"
              :aria-busy="isPhotoBusy"
              @click="pickPhoto(false)"
            )
              span.button-icon.tgico(aria-hidden="true") {{ getIconContent('cameraadd') }}
              | {{ t(hasPersonalPhoto ? 'UserInfo.UpdatePhotoFor' : 'UserInfo.SetPhotoFor', [profileName]) }}
            button.btn-primary.btn-transparent(
              type="button"
              data-testid="edit-contact-suggest-photo"
              :disabled="isPhotoBusy"
              @click="pickPhoto(true)"
            )
              span.button-icon.tgico(aria-hidden="true") {{ getIconContent('edit') }}
              | {{ t('UserInfo.SuggestPhotoFor', [profileName]) }}
            button.btn-primary.btn-transparent.danger(
              v-if="hasPersonalPhoto"
              type="button"
              data-testid="edit-contact-reset-photo"
              :disabled="isPhotoBusy"
              @click="resetPhoto"
            )
              span.button-icon.tgico(aria-hidden="true") {{ getIconContent('delete') }}
              | {{ t('UserInfo.RemovePersonalPhoto') }}
      section.sidebar-left-section-container
        .sidebar-left-section
          .sidebar-left-section-content
            button.btn-primary.btn-transparent.danger(
              type="button"
              data-testid="edit-contact-delete"
              :disabled="isSaving"
              @click="deleteContact"
            )
              span.button-icon.tgico(aria-hidden="true") {{ getIconContent('delete') }}
              | {{ t('PeerInfo.DeleteContact') }}
    section.sidebar-left-section-container(v-if="isNew && shouldSharePhone(data)" data-testid="edit-contact-share-phone-section")
      .sidebar-left-section
        .sidebar-left-section-content
          .row.row-with-padding.row-with-toggle(data-testid="edit-contact-share-phone")
            .row-title-row.row-row
              .row-title {{ t('NewContact.Exception.ShareMyPhoneNumber') }}
              DsSwitch(
                :checked="sharePhone"
                :aria-label="t('NewContact.Exception.ShareMyPhoneNumber')"
                test-id="edit-contact-share-phone-switch"
                @change="onSharePhoneChange"
              )
          .sidebar-left-section-caption {{ t('NewContact.Exception.ShareMyPhoneNumber.Desc', [profileName]) }}
  .edit-contact-loading(v-else-if="isLoading" role="status") {{ t('Loading') }}
  .edit-contact-error(v-else-if="loadError" role="alert")
    p {{ t('Error.AnError') }}
    button.btn-primary(type="button" data-testid="edit-contact-retry" @click="initialize") {{ t('Retry') }}
  Teleport(:to="props.tab.content")
    button.btn-circle.btn-corner.z-depth-1.edit-contact-save.is-visible(
      type="button"
      data-testid="edit-contact-save"
      :class="{hide: !canSave}"
      :disabled="!canSave"
      :aria-label="t('Save')"
      @click="save"
    )
      span.button-icon.tgico(aria-hidden="true") {{ getIconContent('check') }}
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
.edit-contact-tab {
  min-height: 100%;
  padding-block-end: var(--settings-section-gap, var(--ds-space-4));
}

.edit-contact-profile {
  display: grid;
  justify-items: center;
  gap: var(--ds-space-1-5);
  padding: var(--ds-space-5) var(--ds-space-4) var(--ds-space-4);
}

.edit-contact-note-field {
  margin-block-start: var(--ds-space-2);
}

.edit-contact-row-button {
  width: 100%;
  border: 0;
  color: inherit;
  text-align: start;
}

.edit-contact-loading,
.edit-contact-error {
  display: grid;
  min-height: var(--ds-size-192);
  padding: var(--ds-space-8);
  place-content: center;
  text-align: center;
}

@media (max-width: bp.$mobile-max) {
  .edit-contact-profile {
    padding-block-start: var(--ds-space-4);
  }
}
</style>
