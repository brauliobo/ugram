<script setup lang="ts">
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import {getIconContent} from '@components/icon';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import type {Middleware} from '@helpers/middleware';
import type {InputFieldEmoji} from '@components/inputFieldEmoji';
import {
  createEditContactController,
  isEditContactDirty,
  loadEditContactData,
  shouldSharePhone,
  type EditContactData,
  type EditContactDraft,
  type EditContactTabBridge,
  type EditContactManagers,
  type EditContactPayload
} from '@components/vueTabs/editContactModel';

type EditContactLegacyActions = {
  avatar?: {node: HTMLElement},
  pickAvatarAndUpload?: (options: {
    suggest?: boolean,
    onUploaded: () => void
  }) => void,
  confirmResetPhoto?: () => Promise<boolean>,
  confirmDelete?: () => Promise<boolean>
};

const props = defineProps<{
  tab: EditContactTabBridge,
  payload: EditContactPayload,
  managers?: EditContactManagers,
  legacyActions?: EditContactLegacyActions
}>();

const managerAccess = props.managers ? undefined : createManagerAccess(props.tab.managers);
const managers: EditContactManagers = props.managers || {
  usersManager: managerAccess!.get('appUsersManager'),
  privacyManager: managerAccess!.get('appPrivacyManager'),
  profileManager: managerAccess!.get('appProfileManager'),
  notificationsManager: managerAccess!.get('appNotificationsManager'),
  messagesManager: managerAccess!.get('appMessagesManager')
};
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const data = shallowRef<EditContactData>();
const firstName = ref('');
const lastName = ref('');
const sharePhone = ref(true);
const formattedPhone = ref('');
const notificationsEnabled = ref(true);
const isLoading = ref(true);
const isSaving = ref(false);
const noteVersion = ref(0);
const languageVersion = ref(0);
const avatarHost = ref<HTMLDivElement>();
const noteHost = ref<HTMLDivElement>();
let controller: ReturnType<typeof createEditContactController> | undefined;
let noteInput: InputFieldEmoji | undefined;
let avatar: {node: HTMLElement} | undefined;
let avatarMiddleware: Middleware | undefined;

function t(key: Parameters<typeof i18nAdapter.t>[0]) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function currentDraft(): EditContactDraft {
  return {
    firstName: firstName.value,
    lastName: lastName.value,
    note: noteInput?.richValue,
    sharePhone: sharePhone.value
  };
}

const isDirty = computed(() => {
  noteVersion.value;
  return !!data.value && isEditContactDirty(currentDraft(), data.value);
});
const canSave = computed(() => isDirty.value && !isLoading.value && !isSaving.value);
const isNew = computed(() => !!data.value?.isNew);
const hasPersonalPhoto = computed(() => !!data.value?.fullUser?.personal_photo);
const profileName = computed(() => {
  const user = data.value?.user;
  return [user?.first_name, user?.last_name].filter(Boolean).join(' ');
});
const phoneTitle = computed(() => data.value?.user.phone ? formattedPhone.value || data.value.user.phone : t('MobileHidden'));
const phoneVisible = computed(() => !!data.value?.user.phone);

function setTitle() {
  if(!data.value) return;
  props.tab.title.replaceChildren(document.createTextNode(t(data.value.isNew ? 'AddContactTitle' : 'Edit')));
}

async function showError(error: unknown) {
  console.error('edit contact error', error);
  const {toastNew} = await import('@components/toast');
  if(!lifecycle.disposed) toastNew({langPackKey: 'Error.AnError'});
}

async function mountAvatar() {
  if(props.legacyActions?.avatar) {
    avatar = props.legacyActions.avatar;
    avatarHost.value?.append(avatar.node);
    return;
  }

  const {avatarNew} = await import('@components/avatarNew');
  if(lifecycle.disposed || !avatarHost.value) return;

  avatarMiddleware = props.tab.middlewareHelper.get();
  avatar = avatarNew({
    peerId: props.payload,
    size: 120,
    middleware: avatarMiddleware
  });
  avatarHost.value.append(avatar.node);
}

async function mountNoteEditor(loaded: EditContactData) {
  const {InputFieldEmoji} = await import('@components/inputFieldEmoji');
  if(lifecycle.disposed || !noteHost.value) return;

  const field = new InputFieldEmoji({
    label: 'ContactNoteRow',
    name: 'contact-note',
    maxLength: 128,
    withLinebreaks: true
  });
  const note = loaded.fullUser?.note || {
    _: 'textWithEntities' as const,
    text: '',
    entities: []
  };
  field.setRichOriginalValue(note);
  field.input.addEventListener('input', () => noteVersion.value++);
  noteHost.value.append(field.container);
  noteInput = field;
}

async function refreshProfile() {
  if(!controller || !data.value) return;
  const fullUser = await controller.refreshProfile();
  if(fullUser && !lifecycle.disposed) {
    data.value = {...data.value, fullUser};
  }
}

async function pickPhoto(suggest: boolean) {
  if(props.legacyActions?.pickAvatarAndUpload) {
    props.legacyActions.pickAvatarAndUpload({
      suggest,
      onUploaded: () => void refreshProfile()
    });
    return;
  }

  const {pickAvatarAndUpload} = await import('@components/avatarEdit');
  pickAvatarAndUpload({
    managers: props.tab.managers,
    mode: {userId: data.value!.userId, suggest},
    onUploaded: () => void refreshProfile()
  });
}

async function resetPhoto() {
  const confirmed = props.legacyActions?.confirmResetPhoto ?
    await props.legacyActions.confirmResetPhoto() :
    await (async() => {
      const {default: confirmationPopup} = await import('@components/confirmationPopup');
      try {
        await confirmationPopup({
          titleLangKey: 'UserInfo.ResetCustomPhoto',
          descriptionLangKey: 'UserInfo.ResetCustomPhotoDescription',
          button: {langKey: 'Reset', isDanger: true}
        });
        return true;
      } catch{
        return false;
      }
    })();
  if(!confirmed || !data.value) return;

  await managers.profileManager.uploadContactProfilePhoto({userId: data.value.userId, save: true});
  await refreshProfile();
}

async function suggestBirthday() {
  if(!data.value) return;
  const {default: showBirthdayPopup, suggestUserBirthday} = await import('@components/popups/birthday');
  await showBirthdayPopup({
    suggestForPeer: props.payload,
    onSave: (birthday) => suggestUserBirthday(data.value!.userId, birthday)
  });
}

async function deleteContact() {
  const confirmed = props.legacyActions?.confirmDelete ?
    await props.legacyActions.confirmDelete() :
    await (async() => {
      const [{default: PopupPeer}, {default: PopupElement, addCancelButton}] = await Promise.all([
        import('@components/popups/peer'),
        import('@components/popups')
      ]);
      return new Promise<boolean>((resolve) => {
        PopupElement.createPopup(PopupPeer, 'popup-delete-contact', {
          peerId: props.payload,
          titleLangKey: 'DeleteContact',
          descriptionLangKey: 'AreYouSureDeleteContact',
          buttons: addCancelButton([{
            langKey: 'Delete',
            callback: () => resolve(true),
            isDanger: true
          }])
        }).show();
      });
    })();
  if(!confirmed) return;
  await controller?.deleteContact();
}

async function save() {
  if(!controller || !data.value || !canSave.value) return;
  isSaving.value = true;
  try {
    await controller.save(currentDraft(), data.value);
  } finally {
    isSaving.value = false;
  }
}

async function onNotificationsChange(event: Event) {
  const checked = (event.target as HTMLInputElement).checked;
  notificationsEnabled.value = checked;
  try {
    await controller?.toggleNotifications();
  } catch(error) {
    notificationsEnabled.value = !checked;
    await showError(error);
  }
}

async function initialize() {
  const loaded = await loadEditContactData(props.payload, managers);
  if(lifecycle.disposed) return;

  data.value = loaded;
  firstName.value = loaded.user.first_name || '';
  lastName.value = loaded.user.last_name || '';
  if(loaded.user.phone) {
    const {default:formatUserPhone} = await import('@components/wrappers/formatUserPhone');
    formattedPhone.value = formatUserPhone(loaded.user.phone);
  }
  sharePhone.value = true;
  notificationsEnabled.value = loaded.notificationsEnabled;
  controller = createEditContactController({
    managers,
    data: loaded,
    close: () => props.tab.close(),
    onError: (error) => void showError(error)
  });
  setTitle();
  isLoading.value = false;
  await nextTick();
  await Promise.all([mountAvatar(), mountNoteEditor(loaded)]);
}

watch([isDirty, isLoading, isSaving, languageVersion], () => {
  if(!props.tab.content) return;
  const button = props.tab.content.querySelector<HTMLButtonElement>('[data-testid="edit-contact-save"]');
  if(button) button.disabled = !canSave.value;
}, {immediate: true});

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

onMounted(() => {
  props.tab.container.classList.add('edit-peer-container', 'edit-contact-container');
  void initialize().catch((error) => {
    if(lifecycle.disposed) return;
    isLoading.value = false;
    void showError(error);
  });
});

onBeforeUnmount(() => {
  controller?.dispose();
  noteInput?.cleanup?.();
  noteInput?.container.remove();
  avatar?.node.remove();
  avatarMiddleware = undefined;
  props.tab.container.classList.remove('edit-peer-container', 'edit-contact-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.edit-contact-tab(data-testid="edit-contact-tab" :data-ready="data ? 'true' : 'false'" :aria-busy="isLoading || isSaving")
  template(v-if="data")
    .edit-contact-profile
      div.avatar-edit-host(ref="avatarHost" data-testid="edit-contact-avatar")
      .profile-name {{ profileName }}
      .profile-subtitle {{ t('EditContact.OriginalName') }}
    .sidebar-left-section-container
      .sidebar-left-section
        .sidebar-left-section-content
          .input-wrapper
            .input-field
              input.input-field-input(
                id="edit-contact-first-name"
                type="text"
                maxlength="70"
                required
                autocomplete="off"
                data-testid="edit-contact-first-name"
                v-model="firstName"
              )
              .input-field-border
              label(for="edit-contact-first-name") {{ t('FirstName') }}
            .input-field
              input.input-field-input(
                id="edit-contact-last-name"
                type="text"
                maxlength="70"
                autocomplete="off"
                data-testid="edit-contact-last-name"
                v-model="lastName"
              )
              .input-field-border
              label(for="edit-contact-last-name") {{ t('LastName') }}
          div(ref="noteHost" data-testid="edit-contact-note")
          label.row.row-clickable.hover-effect.row-with-padding(v-if="!isNew" data-testid="edit-contact-notifications")
            input(type="checkbox" :checked="notificationsEnabled" @change="onNotificationsChange")
            .row-title-row.row-row
              .row-title {{ t('Notifications') }}
          label.row.row-clickable.hover-effect.row-with-padding(v-if="!isNew && !data.fullUser?.birthday" data-testid="edit-contact-birthday" @click="suggestBirthday")
            .row-title-row.row-row
              .row-title {{ t('SuggestBirthdayRow') }}
          .row.row-with-padding(v-if="isNew" data-testid="edit-contact-phone")
            .row-title-row.row-row
              .row-title {{ phoneTitle }}
              .row-subtitle {{ phoneVisible ? t('Phone') : t('MobileHiddenExceptionInfo') }}
    template(v-if="!isNew")
      .sidebar-left-section-container(data-testid="edit-contact-photo-section")
        .sidebar-left-section
          .sidebar-left-section-content
            .sidebar-left-section-caption {{ t('UserInfo.CustomPhotoHelp') }}
            button.btn-primary.btn-transparent(type="button" data-testid="edit-contact-set-photo" @click="pickPhoto(false)")
              span.button-icon(v-html="getIconContent('cameraadd')")
              | {{ t(hasPersonalPhoto ? 'UserInfo.UpdatePhotoFor' : 'UserInfo.SetPhotoFor', [profileName]) }}
            button.btn-primary.btn-transparent(type="button" data-testid="edit-contact-suggest-photo" @click="pickPhoto(true)")
              span.button-icon(v-html="getIconContent('edit')")
              | {{ t('UserInfo.SuggestPhotoFor', [profileName]) }}
            button.btn-primary.btn-transparent.danger(v-if="hasPersonalPhoto" type="button" data-testid="edit-contact-reset-photo" @click="resetPhoto")
              span.button-icon(v-html="getIconContent('delete')")
              | {{ t('UserInfo.RemovePersonalPhoto') }}
      .sidebar-left-section-container
        .sidebar-left-section
          .sidebar-left-section-content
            button.btn-primary.btn-transparent.danger(type="button" data-testid="edit-contact-delete" @click="deleteContact")
              span.button-icon(v-html="getIconContent('delete')")
              | {{ t('PeerInfo.DeleteContact') }}
    .sidebar-left-section-container(v-if="isNew && shouldSharePhone(data)" data-testid="edit-contact-share-phone-section")
      .sidebar-left-section
        .sidebar-left-section-content
          label.row.row-clickable.hover-effect.row-with-padding(data-testid="edit-contact-share-phone")
            input(type="checkbox" v-model="sharePhone")
            .row-title-row.row-row
              .row-title {{ t('NewContact.Exception.ShareMyPhoneNumber') }}
  template(v-else)
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('Loading') }}
  Teleport(:to="props.tab.content")
    button.btn-circle.btn-corner.z-depth-1.edit-contact-save.is-visible(
      type="button"
      data-testid="edit-contact-save"
      :class="{hide: !canSave}"
      :disabled="!canSave"
      :aria-label="t('Save')"
      @click="save"
    )
      span.button-icon(v-html="getIconContent('check')")
</template>
