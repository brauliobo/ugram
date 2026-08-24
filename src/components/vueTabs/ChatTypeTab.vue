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
import { copyTextToClipboard } from '@helpers/clipboard';
import getPeerEditableUsername from '@appManagers/utils/peers/getPeerEditableUsername';
import { createAdapterLifecycle, createI18nAdapter, createManagerAccess } from '@/vue/adapters';
import rootScope from '@lib/rootScope';
import { getChatTypeChanges, hasChatTypeChanges, isJoinRequestVisible } from '@components/vueTabs/chatTypeModel';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    managers: { type: Object, required: false }
});
const managerAccess = createManagerAccess();
const managers = props.managers || {
    appChatsManager: managerAccess.get('appChatsManager'),
    appProfileManager: managerAccess.get('appProfileManager'),
    appUsersManager: managerAccess.get('appUsersManager')
};
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const chat = shallowRef();
const isBroadcast = ref(false);
const linkedChatId = ref();
const visibility = ref('private');
const username = ref('');
const joinToSend = ref(false);
const joinRequest = ref(false);
const noForwards = ref(false);
const privateLink = ref('');
const isReady = ref(false);
const isSaving = ref(false);
const noForwardsBusy = ref(false);
const usernameValid = ref(true);
let original = {
    visibility: 'private',
    username: '',
    joinToSend: false,
    joinRequest: false,
    noForwards: false
};
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function getDraft() {
    return {
        visibility: visibility.value,
        username: visibility.value === 'public' ? username.value : '',
        joinToSend: joinToSend.value,
        joinRequest: joinRequest.value,
        noForwards: noForwards.value
    };
}
const canApply = computed(() => {
    if (!isReady.value || !hasChatTypeChanges(getDraft(), original))
        return false;
    return visibility.value !== 'public' || usernameValid.value;
});
const joinRequestVisible = computed(() => isJoinRequestVisible(isBroadcast.value, linkedChatId.value, visibility.value, joinToSend.value));
const joinToSendVisible = computed(() => !isBroadcast.value && !!linkedChatId.value);
function getExportedLink() {
    const invite = props.payload.chatFull.exported_invite;
    return (invite === null || invite === void 0 ? void 0 : invite._) === 'chatInviteExported' ? invite.link : '';
}
function load() {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b, _c;
        const [currentChat, broadcast] = yield Promise.all([
            managers.appChatsManager.getChat(props.payload.chatId),
            managers.appChatsManager.isBroadcast(props.payload.chatId)
        ]);
        chat.value = currentChat;
        isBroadcast.value = broadcast;
        const full = props.payload.chatFull;
        linkedChatId.value = full.linked_chat_id;
        const editableUsername = broadcast && chat.value._ === 'channel' ?
            getPeerEditableUsername(chat.value) || '' : '';
        username.value = editableUsername;
        visibility.value = editableUsername ? 'public' : 'private';
        joinToSend.value = !!((_a = chat.value.pFlags) === null || _a === void 0 ? void 0 : _a.join_to_send);
        joinRequest.value = !!((_b = chat.value.pFlags) === null || _b === void 0 ? void 0 : _b.join_request);
        noForwards.value = !!((_c = chat.value.pFlags) === null || _c === void 0 ? void 0 : _c.noforwards);
        privateLink.value = getExportedLink();
        original = getDraft();
        isReady.value = true;
    });
}
function revokeLink() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            const { default: confirmationPopup } = yield import('@components/confirmationPopup');
            yield confirmationPopup({
                titleLangKey: 'RevokeLink',
                descriptionLangKey: 'RevokeAlert',
                button: { langKey: 'RevokeButton', isDanger: true }
            });
            privateLink.value = yield managers.appProfileManager.getChatInviteLink(props.payload.chatId, true);
        }
        catch (_a) { }
    });
}
function toggleNoForwards() {
    return __awaiter(this, void 0, void 0, function* () {
        if (noForwardsBusy.value)
            return;
        const next = noForwards.value;
        noForwardsBusy.value = true;
        try {
            yield managers.appProfileManager.toggleNoForwards(props.payload.chatId.toPeerId(true), next);
            original.noForwards = next;
        }
        catch (error) {
            noForwards.value = !next;
            console.error('toggle no forwards error', error);
        }
        finally {
            noForwardsBusy.value = false;
        }
    });
}
function save() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!canApply.value || isSaving.value)
            return;
        const draft = getDraft();
        const currentChanges = getChatTypeChanges(draft, original);
        isSaving.value = true;
        try {
            if (currentChanges.privacy) {
                if (draft.username && !(yield managers.appChatsManager.checkUsername(props.payload.chatId, draft.username))) {
                    usernameValid.value = false;
                    return;
                }
                if (draft.visibility === 'private' && original.username) {
                    const { default: confirmationPopup } = yield import('@components/confirmationPopup');
                    yield confirmationPopup({
                        descriptionLangKey: isBroadcast.value ? 'ChannelVisibility.Confirm.MakePrivate.Channel' : 'ChannelVisibility.Confirm.MakePrivate.Group',
                        descriptionLangArgs: [original.username],
                        button: { langKey: 'OK' }
                    });
                }
                const channelId = yield managers.appChatsManager.migrateChat(props.payload.chatId);
                if (draft.username) {
                    yield managers.appChatsManager.updateUsername(channelId, draft.username);
                }
                else {
                    yield managers.appChatsManager.makeChannelPrivate(channelId);
                }
            }
            if (currentChanges.joinToSend) {
                yield managers.appChatsManager.toggleJoinToSend(props.payload.chatId, draft.joinToSend);
            }
            if (currentChanges.joinRequest) {
                yield managers.appChatsManager.toggleJoinRequest(props.payload.chatId, draft.joinRequest);
            }
            original = draft;
            props.tab.close();
        }
        catch (error) {
            console.error('change chat type error', error);
        }
        finally {
            isSaving.value = false;
        }
    });
}
function copyLink() {
    copyTextToClipboard(privateLink.value);
    void import('@components/toast').then(({ toastNew }) => toastNew({ langPackKey: 'LinkCopied' }));
}
function onChatUpdate(updatedChatId) {
    if (updatedChatId !== props.payload.chatId || !chat.value)
        return;
    void managers.appChatsManager.getChat(props.payload.chatId).then((nextChat) => {
        var _a, _b, _c;
        chat.value = nextChat;
        joinToSend.value = !!((_a = chat.value.pFlags) === null || _a === void 0 ? void 0 : _a.join_to_send);
        joinRequest.value = !!((_b = chat.value.pFlags) === null || _b === void 0 ? void 0 : _b.join_request);
        noForwards.value = !!((_c = chat.value.pFlags) === null || _c === void 0 ? void 0 : _c.noforwards);
    });
}
onMounted(() => {
    props.tab.container.classList.add('edit-peer-container', 'group-type-container');
    props.tab.listenerSetter.add(rootScope)('chat_update', onChatUpdate);
    i18nAdapter.subscribe(() => {
        languageVersion.value++;
    }, lifecycle);
    void load().catch((error) => console.error('load chat type error', error));
});
onBeforeUnmount(() => {
    props.tab.container.classList.remove('edit-peer-container', 'group-type-container');
    lifecycle.dispose();
});</script>

<template lang="pug">
div.chat-type-tab(data-testid="chat-type-tab" :data-ready="isReady ? 'true' : 'false'")
  .sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        label.row.row-clickable.hover-effect.row-with-padding
          input.chat-type-visibility(type="radio" name="chat-type-visibility" value="private" v-model="visibility" data-testid="chat-type-private")
          .row-title-row.row-row
            .row-title {{ t(isBroadcast ? 'ChannelPrivate' : 'MegaPrivate') }}
        .sidebar-left-section-caption.sidebar-left-section-content {{ t(isBroadcast ? 'ChannelPrivateInfo' : 'MegaPrivateInfo') }}
        label.row.row-clickable.hover-effect.row-with-padding
          input.chat-type-visibility(type="radio" name="chat-type-visibility" value="public" v-model="visibility" data-testid="chat-type-public")
          .row-title-row.row-row
            .row-title {{ t(isBroadcast ? 'ChannelPublic' : 'MegaPublic') }}
        .sidebar-left-section-caption.sidebar-left-section-content {{ t(isBroadcast ? 'ChannelPublicInfo' : 'MegaPublicInfo') }}
  .sidebar-left-section-container(v-if="visibility === 'private' && privateLink")
    .sidebar-left-section
      .sidebar-left-section-content
        button.row.row-clickable.hover-effect.row-with-padding(type="button" data-testid="chat-type-copy-link" @click="copyLink")
          .row-title-row.row-row
            .row-title {{ privateLink }}
      .sidebar-left-section-content
        button.btn-primary.btn-transparent.danger(type="button" data-testid="chat-type-revoke-link" @click="revokeLink") {{ t('RevokeLink') }}
  .sidebar-left-section-container(v-show="visibility === 'public'")
    .sidebar-left-section
      .sidebar-left-section-content
        .input-wrapper
          .input-field
            input.input-field-input(
              id="chat-type-username"
              type="text"
              autocomplete="off"
              data-testid="chat-type-username"
              v-model="username"
              @input="usernameValid = true"
            )
            .input-field-border
            label(for="chat-type-username") {{ t('SetUrlPlaceholder') }}
    .sidebar-left-section-caption.sidebar-left-section-content(v-if="isBroadcast") {{ t('Channel.UsernameAboutChannel') }}
  .sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        label.row.row-with-padding.row-with-toggle(v-if="joinToSendVisible")
          .row-title-row.row-row
            .row-title {{ t('ChannelSettingsJoinToSend') }}
          label.checkbox-field.checkbox-field-toggle
            input.checkbox-field-input(type="checkbox" v-model="joinToSend" data-testid="chat-type-join-to-send")
            .checkbox-toggle
              .checkbox-toggle-circle
        label.row.row-with-padding.row-with-toggle(v-show="joinRequestVisible")
          .row-title-row.row-row
            .row-title {{ t(isBroadcast ? 'ChannelSettingsJoinRequestChannel' : 'ChannelSettingsJoinRequest') }}
          label.checkbox-field.checkbox-field-toggle
            input.checkbox-field-input(type="checkbox" v-model="joinRequest" data-testid="chat-type-join-request")
            .checkbox-toggle
              .checkbox-toggle-circle
    .sidebar-left-section-caption.sidebar-left-section-content(v-if="joinRequestVisible") {{ t(linkedChatId && !isBroadcast ? 'ChannelSettingsJoinToSendInfo' : 'ChannelSettingsJoinRequestInfo') }}
  .sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        label.row.row-with-padding.row-with-toggle
          .row-title-row.row-row
            .row-title {{ t('RestrictSavingContent') }}
          label.checkbox-field.checkbox-field-toggle(:class="{'checkbox-disabled': noForwardsBusy}")
            input.checkbox-field-input(type="checkbox" v-model="noForwards" :disabled="noForwardsBusy" data-testid="chat-type-no-forwards" @change="toggleNoForwards")
            .checkbox-toggle
              .checkbox-toggle-circle
    .sidebar-left-section-caption.sidebar-left-section-content {{ t(isBroadcast ? 'RestrictSavingContentInfoChannel' : 'RestrictSavingContentInfoGroup') }}
  button.btn-circle.btn-corner.z-depth-1.chat-type-apply(
    type="button"
    data-testid="chat-type-apply"
    :class="{'is-visible': canApply, hide: !canApply}"
    :disabled="isSaving"
    @click="save"
  )
    span.tgico.tgico-check
</template>
