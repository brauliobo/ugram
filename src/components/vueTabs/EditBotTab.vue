<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { render } from 'solid-js/web';
import { getIconContent } from '@components/icon';
import { toastNew } from '@components/toast';
import getPeerEditableUsername from '@appManagers/utils/peers/getPeerEditableUsername';
import wrapUrl from '@lib/richTextProcessor/wrapUrl';
import { createAdapterLifecycle, createI18nAdapter, createManagerAccess } from '@/vue/adapters';
import { createEditBotController, isEditBotDirty, loadEditBotData } from '@components/vueTabs/editBotModel';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    managers: { type: Object, required: false },
    legacyWidgets: { type: Object, required: false }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = props.managers ? undefined : createManagerAccess(props.tab.managers);
const managers = props.managers || {
    appUsersManager: managerAccess.get('appUsersManager'),
    appProfileManager: managerAccess.get('appProfileManager'),
    appCommunitiesManager: managerAccess.get('appCommunitiesManager')
};
const data = shallowRef();
const firstName = ref('');
const about = ref('');
const username = ref('');
const initialUsername = ref('');
const usernameStateVersion = ref(0);
const hasAvatarPreview = ref(false);
const isLoading = ref(true);
const isSaving = ref(false);
const languageVersion = ref(0);
const avatarHost = ref();
const usernameHost = ref();
const usernamesHost = ref();
const purchaseHost = ref();
const communityHost = ref();
let controller;
let avatarEditor;
let avatarPreviewDispose;
let avatarPreviewHost;
let usernameInput;
let usernamesSection;
let purchaseCaption;
let communityDispose;
let uploadAvatar;
const botFatherButtons = [{
        suffix: 'intro',
        icon: 'info',
        text: 'EditBot.Buttons.Intro'
    }, {
        suffix: 'commands',
        icon: 'botcom',
        text: 'EditBot.Buttons.Commands'
    }, {
        icon: 'bots',
        text: 'EditBot.Buttons.Settings'
    }];
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function loadPurchaseCaption() {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const { purchaseUsernameCaption } = yield import('@components/sidebarLeft/tabs/purchaseUsernameCaption');
        if (lifecycle.disposed)
            return;
        purchaseCaption = purchaseUsernameCaption();
        (_a = purchaseHost.value) === null || _a === void 0 ? void 0 : _a.append(purchaseCaption.element);
    });
}
const usernameChanged = computed(() => {
    usernameStateVersion.value;
    return !!(usernameInput === null || usernameInput === void 0 ? void 0 : usernameInput.isValidToChange());
});
const isDirty = computed(() => {
    if (!data.value)
        return false;
    return isEditBotDirty({ firstName: firstName.value, about: about.value }, data.value, usernameChanged.value, hasAvatarPreview.value);
});
const canSave = computed(() => isDirty.value && !isLoading.value && !isSaving.value);
function currentDraft() {
    return {
        firstName: firstName.value,
        about: about.value
    };
}
function botFatherUrl(suffix) {
    return wrapUrl('t.me/botfather?start=' + initialUsername.value + (suffix ? '-' + suffix : '')).url;
}
function botFatherOnclick(suffix) {
    const wrapped = wrapUrl('t.me/botfather?start=' + initialUsername.value + (suffix ? '-' + suffix : ''));
    return wrapped.onclick ? wrapped.onclick + '(this)' : undefined;
}
function iconContent(icon) {
    return getIconContent(icon);
}
function mountAvatar(loaded) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        if ((_a = props.legacyWidgets) === null || _a === void 0 ? void 0 : _a.avatarEditor) {
            avatarEditor = props.legacyWidgets.avatarEditor;
            (_b = avatarHost.value) === null || _b === void 0 ? void 0 : _b.append(avatarEditor.container);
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
            avatarPreviewDispose === null || avatarPreviewDispose === void 0 ? void 0 : avatarPreviewDispose();
            avatarPreviewDispose = undefined;
            avatarPreviewHost === null || avatarPreviewHost === void 0 ? void 0 : avatarPreviewHost.replaceChildren();
        });
        avatarEditor = {
            container: editor.container,
            clear: () => editor.clear(),
            getUpload: () => uploadAvatar
        };
        avatarHost.value.append(editor.container);
        avatarPreviewHost = document.createElement('div');
        avatarPreviewHost.className = 'avatar-preview-host';
        editor.container.prepend(avatarPreviewHost);
        avatarPreviewDispose = render(() => SolidJSHotReloadGuardProvider({
            get children() {
                return AvatarNewTsx({
                    class: 'avatar-placeholder',
                    peerId: loaded.peerId,
                    size: 120
                });
            }
        }), avatarPreviewHost);
    });
}
function mountUsernameControls(loaded) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const { UsernameInputField } = yield import('@components/usernameInputField');
        if (lifecycle.disposed || !usernameHost.value)
            return;
        const field = new UsernameInputField({
            label: 'Username',
            name: 'username',
            plainText: true,
            listenerSetter: props.tab.listenerSetter,
            onChange: () => {
                var _a;
                if (!usernameInput)
                    return;
                username.value = usernameInput.value;
                usernameStateVersion.value++;
                purchaseCaption === null || purchaseCaption === void 0 ? void 0 : purchaseCaption.setUsername(((_a = usernameInput.error) === null || _a === void 0 ? void 0 : _a.type) === 'USERNAME_PURCHASE_AVAILABLE' ?
                    usernameInput.value :
                    undefined);
            },
            availableText: 'EditProfile.Username.Available',
            takenText: 'EditProfile.Username.Taken',
            invalidText: 'EditProfile.Username.Invalid'
        }, props.tab.managers);
        field.setOriginalValue(initialUsername.value, true);
        field.input.dataset.testid = 'edit-bot-username';
        usernameInput = field;
        username.value = field.value;
        usernameHost.value.append(field.container);
        if (((_a = props.legacyWidgets) === null || _a === void 0 ? void 0 : _a.mountUsernamesSection) === false || !usernamesHost.value)
            return;
        const { default: UsernamesSection } = yield import('@components/usernamesSection');
        if (lifecycle.disposed)
            return;
        const section = new UsernamesSection({
            peerId: loaded.peerId,
            peer: loaded.user,
            listenerSetter: props.tab.listenerSetter,
            usernameInputField: field,
            middleware: props.tab.middlewareHelper.get()
        });
        usernamesSection = section;
        usernamesHost.value.append(section.container);
    });
}
function mountCommunity(loaded) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        if (((_a = props.legacyWidgets) === null || _a === void 0 ? void 0 : _a.mountCommunity) === false ||
            !loaded.user.pFlags.bot || !loaded.user.pFlags.bot_can_edit || !communityHost.value) {
            return;
        }
        const [{ default: CommunitySection }, { default: SolidJSHotReloadGuardProvider }] = yield Promise.all([
            import('@components/communities/editBotCommunitySection'),
            import('@lib/solidjs/hotReloadGuardProvider')
        ]);
        if (lifecycle.disposed || !communityHost.value)
            return;
        const legacyTab = props.tab;
        communityDispose = render(() => SolidJSHotReloadGuardProvider({
            get children() {
                return CommunitySection({
                    tab: legacyTab,
                    peerId: loaded.peerId,
                    initialUser: loaded.user,
                    initialCommunities: loaded.joinedCommunities
                });
            }
        }), communityHost.value);
    });
}
function load() {
    return __awaiter(this, void 0, void 0, function* () {
        const loaded = yield loadEditBotData(props.payload, managers);
        if (lifecycle.disposed)
            return;
        data.value = loaded;
        firstName.value = loaded.user.first_name;
        about.value = loaded.botInfo.about || '';
        initialUsername.value = getPeerEditableUsername(loaded.user) || '';
        username.value = initialUsername.value;
        controller = createEditBotController({
            data: loaded,
            managers,
            close: () => props.tab.close(),
            onError: (error) => {
                console.error('edit bot error', error);
                toastNew({ langPackKey: 'Error.AnError' });
            }
        });
        isLoading.value = false;
        void Promise.all([
            mountAvatar(loaded),
            mountUsernameControls(loaded),
            mountCommunity(loaded),
            loadPurchaseCaption()
        ]).catch((error) => {
            if (!lifecycle.disposed)
                console.error('edit bot legacy widget error', error);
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
                uploadAvatar: uploadAvatar || (avatarEditor === null || avatarEditor === void 0 ? void 0 : avatarEditor.getUpload())
            });
        }
        finally {
            isSaving.value = false;
        }
    });
}
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
onMounted(() => {
    props.tab.container.classList.add('edit-profile-container');
    void load().catch((error) => {
        if (lifecycle.disposed)
            return;
        console.error('load edit bot error', error);
        isLoading.value = false;
    });
});
onBeforeUnmount(() => {
    controller === null || controller === void 0 ? void 0 : controller.dispose();
    avatarPreviewDispose === null || avatarPreviewDispose === void 0 ? void 0 : avatarPreviewDispose();
    communityDispose === null || communityDispose === void 0 ? void 0 : communityDispose();
    usernamesSection === null || usernamesSection === void 0 ? void 0 : usernamesSection.container.remove();
    usernameInput = undefined;
    avatarEditor === null || avatarEditor === void 0 ? void 0 : avatarEditor.clear();
    avatarEditor === null || avatarEditor === void 0 ? void 0 : avatarEditor.container.remove();
    purchaseCaption === null || purchaseCaption === void 0 ? void 0 : purchaseCaption.element.remove();
    props.tab.container.classList.remove('edit-profile-container');
    lifecycle.dispose();
});</script>

<template lang="pug">
div.edit-bot-tab(data-testid="edit-bot-tab" :aria-busy="isLoading || isSaving")
  template(v-if="data")
    .sidebar-left-section-container
      .sidebar-left-section
        .sidebar-left-section-content
          div.avatar-edit-host(ref="avatarHost" data-testid="edit-bot-avatar")
          .input-wrapper
            .input-field
              input.input-field-input(
                id="edit-bot-name"
                type="text"
                autocomplete="off"
                maxlength="70"
                data-testid="edit-bot-name"
                v-model="firstName"
              )
              .input-field-border
              label(for="edit-bot-name") {{ t('EditProfile.FirstNameLabel') }}
            .input-field
              textarea.input-field-input(
                id="edit-bot-about"
                autocomplete="off"
                rows="2"
                :maxlength="data.bioMaxLength"
                data-testid="edit-bot-about"
                v-model="about"
              )
              .input-field-border
              label(for="edit-bot-about") {{ t('DescriptionPlaceholder') }}
    .sidebar-left-section-container
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-section-caption {{ t('EditBot.Buttons.Caption') }}
          a.btn-primary.btn-transparent(
            v-for="action in botFatherButtons"
            :key="action.text"
            :href="botFatherUrl(action.suffix)"
            :onclick="botFatherOnclick(action.suffix)"
            :data-testid="'edit-bot-botfather-' + (action.suffix || 'settings')"
          )
            span.button-icon {{ iconContent(action.icon) }}
            | {{ t(action.text) }}
    div.edit-bot-community-host(ref="communityHost" data-testid="edit-bot-community")
    .sidebar-left-section-container
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('EditAccount.Username') }}
          div(ref="usernameHost" data-testid="edit-bot-username-host")
          div(ref="usernamesHost" data-testid="edit-bot-usernames")
        .sidebar-left-section-caption.sidebar-left-section-content
          span {{ t('EditBot.Username.Caption') }}
          span(ref="purchaseHost")
  template(v-else)
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('Loading') }}
  Teleport(:to="props.tab.content")
    button.btn-circle.btn-corner.z-depth-1.edit-bot-save.is-visible(
      v-if="canSave"
      type="button"
      data-testid="edit-bot-save"
      :disabled="isSaving"
      :aria-label="t('Save')"
      @click="save"
    )
      span.button-icon {{ iconContent('check') }}
</template>
