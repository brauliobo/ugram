<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { getIconContent } from '@components/icon';
import { createAdapterLifecycle, createI18nAdapter, createManagerAccess } from '@/vue/adapters';
import { createEditContactController, isEditContactDirty, loadEditContactData, shouldSharePhone } from '@components/vueTabs/editContactModel';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Number, required: true },
    managers: { type: Object, required: false },
    legacyActions: { type: Object, required: false }
});
const managerAccess = props.managers ? undefined : createManagerAccess(props.tab.managers);
const managers = props.managers || {
    usersManager: managerAccess.get('appUsersManager'),
    privacyManager: managerAccess.get('appPrivacyManager'),
    profileManager: managerAccess.get('appProfileManager'),
    notificationsManager: managerAccess.get('appNotificationsManager'),
    messagesManager: managerAccess.get('appMessagesManager')
};
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const data = shallowRef();
const firstName = ref('');
const lastName = ref('');
const sharePhone = ref(true);
const formattedPhone = ref('');
const notificationsEnabled = ref(true);
const isLoading = ref(true);
const isSaving = ref(false);
const noteVersion = ref(0);
const languageVersion = ref(0);
const avatarHost = ref();
const noteHost = ref();
let controller;
let noteInput;
let avatar;
let avatarMiddleware;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function currentDraft() {
    return {
        firstName: firstName.value,
        lastName: lastName.value,
        note: noteInput === null || noteInput === void 0 ? void 0 : noteInput.richValue,
        sharePhone: sharePhone.value
    };
}
const isDirty = computed(() => {
    noteVersion.value;
    return !!data.value && isEditContactDirty(currentDraft(), data.value);
});
const canSave = computed(() => isDirty.value && !isLoading.value && !isSaving.value);
const isNew = computed(() => { var _a; return !!((_a = data.value) === null || _a === void 0 ? void 0 : _a.isNew); });
const hasPersonalPhoto = computed(() => { var _a, _b; return !!((_b = (_a = data.value) === null || _a === void 0 ? void 0 : _a.fullUser) === null || _b === void 0 ? void 0 : _b.personal_photo); });
const profileName = computed(() => {
    var _a;
    const user = (_a = data.value) === null || _a === void 0 ? void 0 : _a.user;
    return [user === null || user === void 0 ? void 0 : user.first_name, user === null || user === void 0 ? void 0 : user.last_name].filter(Boolean).join(' ');
});
const phoneTitle = computed(() => { var _a; return ((_a = data.value) === null || _a === void 0 ? void 0 : _a.user.phone) ? formattedPhone.value || data.value.user.phone : t('MobileHidden'); });
const phoneVisible = computed(() => { var _a; return !!((_a = data.value) === null || _a === void 0 ? void 0 : _a.user.phone); });
function setTitle() {
    if (!data.value)
        return;
    props.tab.title.replaceChildren(document.createTextNode(t(data.value.isNew ? 'AddContactTitle' : 'Edit')));
}
function showError(error) {
    return __awaiter(this, void 0, void 0, function* () {
        console.error('edit contact error', error);
        const { toastNew } = yield import('@components/toast');
        if (!lifecycle.disposed)
            toastNew({ langPackKey: 'Error.AnError' });
    });
}
function mountAvatar() {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        if ((_a = props.legacyActions) === null || _a === void 0 ? void 0 : _a.avatar) {
            avatar = props.legacyActions.avatar;
            (_b = avatarHost.value) === null || _b === void 0 ? void 0 : _b.append(avatar.node);
            return;
        }
        const { avatarNew } = yield import('@components/avatarNew');
        if (lifecycle.disposed || !avatarHost.value)
            return;
        avatarMiddleware = props.tab.middlewareHelper.get();
        avatar = avatarNew({
            peerId: props.payload,
            size: 120,
            middleware: avatarMiddleware
        });
        avatarHost.value.append(avatar.node);
    });
}
function mountNoteEditor(loaded) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const { InputFieldEmoji } = yield import('@components/inputFieldEmoji');
        if (lifecycle.disposed || !noteHost.value)
            return;
        const field = new InputFieldEmoji({
            label: 'ContactNoteRow',
            name: 'contact-note',
            maxLength: 128,
            withLinebreaks: true
        });
        const note = ((_a = loaded.fullUser) === null || _a === void 0 ? void 0 : _a.note) || {
            _: 'textWithEntities',
            text: '',
            entities: []
        };
        field.setRichOriginalValue(note);
        field.input.addEventListener('input', () => noteVersion.value++);
        noteHost.value.append(field.container);
        noteInput = field;
    });
}
function refreshProfile() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!controller || !data.value)
            return;
        const fullUser = yield controller.refreshProfile();
        if (fullUser && !lifecycle.disposed) {
            data.value = Object.assign(Object.assign({}, data.value), { fullUser });
        }
    });
}
function pickPhoto(suggest) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        if ((_a = props.legacyActions) === null || _a === void 0 ? void 0 : _a.pickAvatarAndUpload) {
            props.legacyActions.pickAvatarAndUpload({
                suggest,
                onUploaded: () => void refreshProfile()
            });
            return;
        }
        const { pickAvatarAndUpload } = yield import('@components/avatarEdit');
        pickAvatarAndUpload({
            managers: props.tab.managers,
            mode: { userId: data.value.userId, suggest },
            onUploaded: () => void refreshProfile()
        });
    });
}
function resetPhoto() {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const confirmed = ((_a = props.legacyActions) === null || _a === void 0 ? void 0 : _a.confirmResetPhoto) ?
            yield props.legacyActions.confirmResetPhoto() :
            yield (() => __awaiter(this, void 0, void 0, function* () {
                const { default: confirmationPopup } = yield import('@components/confirmationPopup');
                try {
                    yield confirmationPopup({
                        titleLangKey: 'UserInfo.ResetCustomPhoto',
                        descriptionLangKey: 'UserInfo.ResetCustomPhotoDescription',
                        button: { langKey: 'Reset', isDanger: true }
                    });
                    return true;
                }
                catch (_a) {
                    return false;
                }
            }))();
        if (!confirmed || !data.value)
            return;
        yield managers.profileManager.uploadContactProfilePhoto({ userId: data.value.userId, save: true });
        yield refreshProfile();
    });
}
function suggestBirthday() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!data.value)
            return;
        const { default: showBirthdayPopup, suggestUserBirthday } = yield import('@components/popups/birthday');
        yield showBirthdayPopup({
            suggestForPeer: props.payload,
            onSave: (birthday) => suggestUserBirthday(data.value.userId, birthday)
        });
    });
}
function deleteContact() {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const confirmed = ((_a = props.legacyActions) === null || _a === void 0 ? void 0 : _a.confirmDelete) ?
            yield props.legacyActions.confirmDelete() :
            yield (() => __awaiter(this, void 0, void 0, function* () {
                const [{ default: PopupPeer }, { default: PopupElement, addCancelButton }] = yield Promise.all([
                    import('@components/popups/peer'),
                    import('@components/popups')
                ]);
                return new Promise((resolve) => {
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
            }))();
        if (!confirmed)
            return;
        yield (controller === null || controller === void 0 ? void 0 : controller.deleteContact());
    });
}
function save() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!controller || !data.value || !canSave.value)
            return;
        isSaving.value = true;
        try {
            yield controller.save(currentDraft(), data.value);
        }
        finally {
            isSaving.value = false;
        }
    });
}
function onNotificationsChange(event) {
    return __awaiter(this, void 0, void 0, function* () {
        const checked = event.target.checked;
        notificationsEnabled.value = checked;
        try {
            yield (controller === null || controller === void 0 ? void 0 : controller.toggleNotifications());
        }
        catch (error) {
            notificationsEnabled.value = !checked;
            yield showError(error);
        }
    });
}
function initialize() {
    return __awaiter(this, void 0, void 0, function* () {
        const loaded = yield loadEditContactData(props.payload, managers);
        if (lifecycle.disposed)
            return;
        data.value = loaded;
        firstName.value = loaded.user.first_name || '';
        lastName.value = loaded.user.last_name || '';
        if (loaded.user.phone) {
            const { default: formatUserPhone } = yield import('@components/wrappers/formatUserPhone');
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
        yield nextTick();
        yield Promise.all([mountAvatar(), mountNoteEditor(loaded)]);
    });
}
watch([isDirty, isLoading, isSaving, languageVersion], () => {
    if (!props.tab.content)
        return;
    const button = props.tab.content.querySelector('[data-testid="edit-contact-save"]');
    if (button)
        button.disabled = !canSave.value;
}, { immediate: true });
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
onMounted(() => {
    props.tab.container.classList.add('edit-peer-container', 'edit-contact-container');
    void initialize().catch((error) => {
        if (lifecycle.disposed)
            return;
        isLoading.value = false;
        void showError(error);
    });
});
onBeforeUnmount(() => {
    var _a;
    controller === null || controller === void 0 ? void 0 : controller.dispose();
    (_a = noteInput === null || noteInput === void 0 ? void 0 : noteInput.cleanup) === null || _a === void 0 ? void 0 : _a.call(noteInput);
    noteInput === null || noteInput === void 0 ? void 0 : noteInput.container.remove();
    avatar === null || avatar === void 0 ? void 0 : avatar.node.remove();
    avatarMiddleware = undefined;
    props.tab.container.classList.remove('edit-peer-container', 'edit-contact-container');
    lifecycle.dispose();
});</script>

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
