<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { render } from 'solid-js/web';
import { createEditProfileConnectedBotController, createEditProfileController, isEditProfileDirty, loadEditProfileData } from '@components/vueTabs/editProfileModel';
import { createAdapterLifecycle, createI18nAdapter, createManagerAccess, subscribeToRootScopeEvent } from '@/vue/adapters';
import { getIconContent } from '@components/icon';
import getPeerEditableUsername from '@appManagers/utils/peers/getPeerEditableUsername';
import rootScope from '@lib/rootScope';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import showPickUserPopup from '@components/popups/pickUser';
import showBirthdayPopup, { saveMyBirthday } from '@components/popups/birthday';
import { toastNew } from '@components/toast';
import { purchaseUsernameCaption } from '@components/sidebarLeft/tabs/purchaseUsernameCaption';
import { trackAvatarUpload } from '@stores/avatarUpload';
import { getHeavyAnimationPromise } from '@hooks/useHeavyAnimationCheck';
import placeCaretAtEnd from '@helpers/dom/placeCaretAtEnd';
import shake from '@helpers/dom/shake';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    managers: { type: Object, required: false },
    legacyWidgets: { type: Object, required: false },
    openChatAutomation: { type: Function, required: false },
    confirmUnsaved: { type: Function, required: false },
    eventSource: { type: Object, required: false },
    connectedBotTitle: { type: Function, required: false }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = props.managers ? undefined : createManagerAccess(props.tab.managers);
const managers = props.managers || {
    appUsersManager: managerAccess.get('appUsersManager'),
    appProfileManager: managerAccess.get('appProfileManager'),
    appBusinessManager: managerAccess.get('appBusinessManager')
};
const data = shallowRef();
const firstName = ref('');
const lastName = ref('');
const bio = ref('');
const username = ref('');
const usernameVersion = ref(0);
const personalChannelId = ref(0);
const initialPersonalChannelId = ref(0);
const personalChannelTitle = ref('');
const hasBirthday = ref(false);
const hasAvatarPreview = ref(false);
const isLoading = ref(true);
const isSaving = ref(false);
const languageVersion = ref(0);
const connectedBotSnapshot = ref({ loaded: false, failed: false });
const avatarHost = ref();
const usernameHost = ref();
const usernamesHost = ref();
const purchaseHost = ref();
const personalChannelTitleHost = ref();
const chatAutomationTitleHost = ref();
let controller;
let connectedBotController;
let avatarEditor;
let avatarPreviewDispose;
let avatarPreviewHost;
let uploadAvatar;
let usernameInput;
let usernamesSection;
let purchaseCaption;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function currentDraft() {
    return {
        firstName: firstName.value,
        lastName: lastName.value,
        bio: bio.value
    };
}
function setFirstName(event) {
    firstName.value = event.target.value;
}
function setLastName(event) {
    lastName.value = event.target.value;
}
function setBio(event) {
    bio.value = event.target.value;
}
const usernameChanged = computed(() => {
    usernameVersion.value;
    return !!(usernameInput === null || usernameInput === void 0 ? void 0 : usernameInput.isValidToChange());
});
const personalChannelChanged = computed(() => personalChannelId.value !== initialPersonalChannelId.value);
const isDirty = computed(() => !!data.value && isEditProfileDirty(currentDraft(), data.value, usernameChanged.value, personalChannelChanged.value, hasAvatarPreview.value));
const canSave = computed(() => isDirty.value && !isLoading.value && !isSaving.value);
function replacePeerTitle(host, element) {
    host === null || host === void 0 ? void 0 : host.replaceChildren(element);
}
function updatePersonalChannelTitle() {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const channelId = personalChannelId.value;
        if (!channelId) {
            personalChannelTitle.value = t('EditProfile.PersonalChannel.Add');
            (_a = personalChannelTitleHost.value) === null || _a === void 0 ? void 0 : _a.replaceChildren();
            return;
        }
        const title = yield wrapPeerTitle({ peerId: channelId.toPeerId(true) });
        if (channelId !== personalChannelId.value || lifecycle.disposed)
            return;
        personalChannelTitle.value = title.textContent || '';
        replacePeerTitle(personalChannelTitleHost.value, title);
    });
}
function updateConnectedBotTitle(bot) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        if (!bot) {
            (_a = chatAutomationTitleHost.value) === null || _a === void 0 ? void 0 : _a.replaceChildren();
            return;
        }
        const title = props.connectedBotTitle ?
            document.createTextNode(yield props.connectedBotTitle(bot)) :
            yield wrapPeerTitle({ peerId: bot.bot_id.toPeerId(false) });
        if (lifecycle.disposed || connectedBotSnapshot.value.bot !== bot)
            return;
        (_b = chatAutomationTitleHost.value) === null || _b === void 0 ? void 0 : _b.replaceChildren(title);
    });
}
function mountAvatar() {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        if ((_a = props.legacyWidgets) === null || _a === void 0 ? void 0 : _a.avatarEditor) {
            avatarEditor = props.legacyWidgets.avatarEditor;
            avatarEditor.onChange = (payload) => {
                uploadAvatar = payload;
                hasAvatarPreview.value = true;
            };
            (_b = avatarHost.value) === null || _b === void 0 ? void 0 : _b.append(avatarEditor.container);
            hasAvatarPreview.value = !!avatarEditor.getUpload();
            return;
        }
        const [{ default: AvatarEdit }, { AvatarNewTsx }, { default: SolidJSHotReloadGuardProvider }] = yield Promise.all([
            import('@components/avatarEdit'),
            import('@components/avatarNew'),
            import('@lib/solidjs/hotReloadGuardProvider')
        ]);
        if (lifecycle.disposed || !avatarHost.value)
            return;
        const editor = new AvatarEdit((payload) => {
            if (lifecycle.disposed)
                return;
            uploadAvatar = payload;
            hasAvatarPreview.value = true;
        });
        avatarEditor = {
            container: editor.container,
            clear: () => editor.clear(),
            getUpload: () => undefined
        };
        avatarEditor.getUpload = () => uploadAvatar;
        avatarHost.value.append(editor.container);
        avatarPreviewHost = document.createElement('div');
        avatarPreviewHost.className = 'avatar-preview-host';
        editor.container.prepend(avatarPreviewHost);
        avatarPreviewDispose = render(() => SolidJSHotReloadGuardProvider({
            get children() {
                return AvatarNewTsx({
                    class: 'avatar-placeholder',
                    peerId: rootScope.myId,
                    size: 120
                });
            }
        }), avatarPreviewHost);
    });
}
function mountUsernameControls(loaded) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        const { UsernameInputField } = yield import('@components/usernameInputField');
        if (lifecycle.disposed || !usernameHost.value)
            return;
        const field = new UsernameInputField({
            label: 'EditProfile.Username.Label',
            name: 'username',
            plainText: true,
            listenerSetter: props.tab.listenerSetter,
            onChange: () => {
                var _a;
                if (!usernameInput)
                    return;
                username.value = usernameInput.value;
                usernameVersion.value++;
                purchaseCaption === null || purchaseCaption === void 0 ? void 0 : purchaseCaption.setUsername(((_a = usernameInput.error) === null || _a === void 0 ? void 0 : _a.type) === 'USERNAME_PURCHASE_AVAILABLE' ? usernameInput.value : undefined);
            },
            availableText: 'EditProfile.Username.Available',
            takenText: 'EditProfile.Username.Taken',
            invalidText: 'EditProfile.Username.Invalid'
        }, props.tab.managers);
        const initialUsername = getPeerEditableUsername(loaded.user) || '';
        field.setOriginalValue(initialUsername, true);
        field.input.dataset.testid = 'edit-profile-username';
        usernameInput = field;
        username.value = field.value;
        usernameHost.value.append(field.container);
        const caption = purchaseUsernameCaption();
        purchaseCaption = caption;
        (_a = purchaseHost.value) === null || _a === void 0 ? void 0 : _a.append(caption.element);
        if (((_b = props.legacyWidgets) === null || _b === void 0 ? void 0 : _b.mountUsernamesSection) === false || !usernamesHost.value)
            return;
        const { default: UsernamesSection } = yield import('@components/usernamesSection');
        if (lifecycle.disposed)
            return;
        usernamesSection = new UsernamesSection({
            peerId: rootScope.myId,
            peer: loaded.user,
            listenerSetter: props.tab.listenerSetter,
            usernameInputField: field,
            middleware: props.tab.middlewareHelper.get()
        });
        usernamesHost.value.append(usernamesSection.container);
    });
}
function openPersonalChannelPicker() {
    return __awaiter(this, void 0, void 0, function* () {
        let channelIds;
        try {
            channelIds = yield managers.appProfileManager.getAdminedPersonalChannels();
        }
        catch (error) {
            console.error('getAdminedPersonalChannels error:', error);
            toastNew({ langPackKey: 'Error.AnError' });
            return;
        }
        if (!channelIds.length && !personalChannelId.value) {
            toastNew({ langPackKey: 'EditProfile.PersonalChannel.NoChannels' });
            return;
        }
        const peerIds = channelIds.map((id) => id.toPeerId(true));
        showPickUserPopup({
            titleLangKey: 'EditProfile.PersonalChannel.PickerTitle',
            peerType: ['custom'],
            getMoreCustom: () => __awaiter(this, void 0, void 0, function* () { return ({ result: peerIds, isEnd: true }); }),
            noSearch: true,
            onSelect: (chosen) => {
                const nextId = chosen[0].peerId.toChatId();
                if (nextId === personalChannelId.value)
                    return;
                personalChannelId.value = nextId;
                void updatePersonalChannelTitle();
            },
            footerButtonProps: personalChannelId.value ? {
                color: 'danger',
                langKey: 'EditProfile.PersonalChannel.Remove',
                callback: () => {
                    personalChannelId.value = 0;
                    void updatePersonalChannelTitle();
                }
            } : undefined
        });
    });
}
function openChatAutomation() {
    return __awaiter(this, void 0, void 0, function* () {
        if (connectedBotSnapshot.value.failed) {
            yield (connectedBotController === null || connectedBotController === void 0 ? void 0 : connectedBotController.load(managers.appBusinessManager.getConnectedBot(true)));
            if (!connectedBotSnapshot.value.loaded) {
                toastNew({ langPackKey: 'Error.AnError' });
                return;
            }
        }
        if (!connectedBotSnapshot.value.loaded)
            return;
        if (props.openChatAutomation) {
            props.openChatAutomation(connectedBotSnapshot.value.bot);
            return;
        }
        const { AppChatAutomationTab } = yield import('@components/solidJsTabs/tabs');
        if (!lifecycle.disposed) {
            void props.tab.slider.createTab(AppChatAutomationTab).open({ connectedBot: connectedBotSnapshot.value.bot });
        }
    });
}
function addBirthday() {
    return __awaiter(this, void 0, void 0, function* () {
        yield showBirthdayPopup({
            onSave: (date) => __awaiter(this, void 0, void 0, function* () {
                if (yield saveMyBirthday(date)) {
                    hasBirthday.value = true;
                    return true;
                }
                return false;
            })
        });
    });
}
function save() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!controller || !data.value || !canSave.value)
            return;
        isSaving.value = true;
        try {
            yield controller.save({
                draft: currentDraft(),
                username: username.value,
                usernameChanged: usernameChanged.value,
                personalChannelId: personalChannelId.value,
                uploadAvatar: uploadAvatar || (avatarEditor === null || avatarEditor === void 0 ? void 0 : avatarEditor.getUpload())
            });
        }
        finally {
            isSaving.value = false;
        }
    });
}
function confirmClose() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!isDirty.value)
            return;
        if (props.confirmUnsaved)
            return props.confirmUnsaved();
        const { default: confirmationPopup } = yield import('@components/confirmationPopup');
        if (lifecycle.disposed)
            return;
        const saveButton = { langKey: 'Save' };
        try {
            yield confirmationPopup({
                titleLangKey: 'UnsavedChanges',
                descriptionLangKey: 'UnsavedChangesDescription',
                button: saveButton,
                buttons: [saveButton, { isCancel: true, langKey: 'Discard' }],
                rejectWithReason: true
            });
        }
        catch (reason) {
            if (reason === 'closed')
                throw new Error();
            return;
        }
        yield save();
        return true;
    });
}
function focusRequestedField() {
    const focusOn = props.payload.focusOn;
    if (!focusOn)
        return;
    void getHeavyAnimationPromise().then(() => {
        const focusMap = {
            'first-name': document.querySelector('[data-testid="edit-profile-first-name"]'),
            'last-name': document.querySelector('[data-testid="edit-profile-last-name"]'),
            username: usernameInput === null || usernameInput === void 0 ? void 0 : usernameInput.input,
            bio: document.querySelector('[data-testid="edit-profile-bio"]')
        };
        const target = focusMap[focusOn];
        if (target) {
            placeCaretAtEnd(target);
        }
        else if (focusOn === 'set-photo' && avatarEditor) {
            shake(avatarEditor.container);
        }
    });
}
function initialize() {
    return __awaiter(this, void 0, void 0, function* () {
        const loaded = yield loadEditProfileData(props.payload);
        if (lifecycle.disposed)
            return;
        data.value = loaded;
        firstName.value = loaded.user.first_name || '';
        lastName.value = loaded.user.last_name || '';
        bio.value = loaded.userFull.about || '';
        const channelId = loaded.userFull.personal_channel_id;
        initialPersonalChannelId.value = channelId ? channelId.toChatId() : 0;
        personalChannelId.value = initialPersonalChannelId.value;
        hasBirthday.value = !!loaded.userFull.birthday;
        controller = createEditProfileController({
            data: loaded,
            managers,
            initialPersonalChannelId: initialPersonalChannelId.value,
            close: () => props.tab.close(),
            onAvatarUpload: ({ file, video }) => trackAvatarUpload(rootScope.myId, { file, video }),
            onError: (error) => {
                console.error('edit profile error', error);
                toastNew({ langPackKey: 'Error.AnError' });
            }
        });
        isLoading.value = false;
        void updatePersonalChannelTitle();
        yield nextTick();
        yield Promise.all([mountAvatar(), mountUsernameControls(loaded)]);
        focusRequestedField();
    });
}
i18nAdapter.subscribe(() => {
    languageVersion.value++;
    void updatePersonalChannelTitle();
}, lifecycle);
onMounted(() => {
    props.tab.container.classList.add('edit-profile-container');
    connectedBotController = createEditProfileConnectedBotController(props.payload.connectedBot);
    connectedBotController.subscribe((snapshot) => {
        connectedBotSnapshot.value = snapshot;
        void updateConnectedBotTitle(snapshot.bot);
    });
    const onConnectedBotUpdate = (bot) => {
        connectedBotController === null || connectedBotController === void 0 ? void 0 : connectedBotController.update(bot);
    };
    subscribeToRootScopeEvent('chat_automation_update', onConnectedBotUpdate, lifecycle, props.eventSource);
    props.tab.setConfirmationGuard(confirmClose);
    void initialize().catch((error) => {
        if (lifecycle.disposed)
            return;
        isLoading.value = false;
        console.error('load edit profile error', error);
        toastNew({ langPackKey: 'Error.AnError' });
    });
});
onBeforeUnmount(() => {
    props.tab.setConfirmationGuard();
    controller === null || controller === void 0 ? void 0 : controller.dispose();
    connectedBotController === null || connectedBotController === void 0 ? void 0 : connectedBotController.dispose();
    avatarPreviewDispose === null || avatarPreviewDispose === void 0 ? void 0 : avatarPreviewDispose();
    usernamesSection === null || usernamesSection === void 0 ? void 0 : usernamesSection.container.remove();
    usernameInput = undefined;
    purchaseCaption === null || purchaseCaption === void 0 ? void 0 : purchaseCaption.element.remove();
    avatarEditor === null || avatarEditor === void 0 ? void 0 : avatarEditor.clear();
    avatarEditor === null || avatarEditor === void 0 ? void 0 : avatarEditor.container.remove();
    props.tab.container.classList.remove('edit-profile-container');
    lifecycle.dispose();
});</script>

<template lang="pug">
div.edit-profile-tab(data-testid="edit-profile-tab" :data-ready="data ? 'true' : 'false'" :aria-busy="isLoading || isSaving")
  template(v-if="data")
    .sidebar-left-section-container
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            div.avatar-edit-host(ref="avatarHost" data-testid="edit-profile-avatar")
            .input-wrapper
              .input-field
                input.input-field-input(
                  id="edit-profile-first-name"
                  type="text"
                  autocomplete="off"
                  maxlength="70"
                  data-testid="edit-profile-first-name"
                  :value="firstName"
                  @input="setFirstName"
                )
                .input-field-border
                label(for="edit-profile-first-name") {{ t('EditProfile.FirstNameLabel') }}
              .input-field
                input.input-field-input(
                  id="edit-profile-last-name"
                  type="text"
                  autocomplete="off"
                  maxlength="64"
                  data-testid="edit-profile-last-name"
                  :value="lastName"
                  @input="setLastName"
                )
                .input-field-border
                label(for="edit-profile-last-name") {{ t('Login.Register.LastName.Placeholder') }}
              .input-field
                textarea.input-field-input(
                  id="edit-profile-bio"
                  autocomplete="off"
                  rows="2"
                  :maxlength="data.bioMaxLength"
                  data-testid="edit-profile-bio"
                  :value="bio"
                  @input="setBio"
                )
                .input-field-border
                label(for="edit-profile-bio") {{ t('EditProfile.BioLabel') }}
            .row.row-clickable.hover-effect.row-with-padding(v-if="!hasBirthday" data-testid="edit-profile-birthday" @click="addBirthday")
              span.tgico.row-icon.gift {{ getIconContent('gift') }}
              .row-title-row.row-row
                .row-title {{ t('EditProfile.AddBirthdayRow') }}
    .sidebar-left-section-container
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .sidebar-left-h2.sidebar-left-section-name {{ t('EditAccount.Username') }}
            div(ref="usernameHost" data-testid="edit-profile-username-host")
            div(ref="usernamesHost" data-testid="edit-profile-usernames")
          .sidebar-left-section-caption.sidebar-left-section-content
            span(ref="purchaseHost")
            span {{ t('UsernameHelp') }}
    .sidebar-left-section-container
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .sidebar-left-h2.sidebar-left-section-name {{ t('EditProfile.PersonalChannel.Title') }}
            .sidebar-left-section-caption {{ t('EditProfile.PersonalChannel.Description') }}
            .row.row-clickable.hover-effect.row-with-padding(data-testid="edit-profile-personal-channel" @click="openPersonalChannelPicker")
              span.tgico.row-icon.newchannel {{ getIconContent('newchannel') }}
              .row-title-row.row-row
                .row-title {{ personalChannelId ? personalChannelTitle : t('EditProfile.PersonalChannel.Label') }}
                span.row-title.row-title-right.row-title-right-secondary(v-if="!personalChannelId" ref="personalChannelTitleHost") {{ personalChannelTitle }}
                span(v-else ref="personalChannelTitleHost")
    .sidebar-left-section-container
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .sidebar-left-h2.sidebar-left-section-name {{ t('ChatAutomation.Title') }}
            .sidebar-left-section-caption {{ t('ChatAutomation.ProfileDescription') }}
            .row.row-clickable.hover-effect.row-with-padding(
              :class="{'is-disabled': !connectedBotSnapshot.loaded && !connectedBotSnapshot.failed}"
              data-testid="edit-profile-chat-automation"
              @click="openChatAutomation"
            )
              span.tgico.row-icon.bots {{ getIconContent('bots') }}
              .row-title-row.row-row
                .row-title {{ connectedBotSnapshot.bot ? '' : t('ChatAutomation.ProfileLabel') }}
                span.row-title.row-title-right.row-title-right-secondary(v-if="connectedBotSnapshot.bot" ref="chatAutomationTitleHost")
                span.primary(v-else) {{ connectedBotSnapshot.failed ? t('ChatAutomation.LoadFailed') : connectedBotSnapshot.loaded ? t('ChatAutomation.Off') : t('Loading') }}
  template(v-else)
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('Loading') }}
  Teleport(:to="props.tab.content")
    button.btn-circle.btn-corner.z-depth-1.edit-profile-save.is-visible(
      v-if="canSave"
      type="button"
      data-testid="edit-profile-save"
      :disabled="isSaving"
      :aria-label="t('Save')"
      @click="save"
    )
      span.button-icon {{ getIconContent('check') }}
</template>
