<script setup vapor>import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import ButtonIcon from '@components/buttonIcon';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import {canSaveEditChat, createEditChatController} from '@components/vueTabs/editChatModel';
import {openEmojiStatusPicker} from '@components/sidebarLeft/emojiStatusPicker';
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: true},
    managers: {type: Object, required: false},
    navigation: {type: Object, required: false},
    onDelete: {type: Function, required: false}
});
const managerAccess = props.managers ? undefined : createManagerAccess(props.tab.managers);
const managers = props.managers || {
    appAccountManager: managerAccess.get('appAccountManager'),
    appChatsManager: managerAccess.get('appChatsManager'),
    appEmojiManager: managerAccess.get('appEmojiManager'),
    appStickersManager: managerAccess.get('appStickersManager'),
    appProfileManager: managerAccess.get('appProfileManager')
};
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = shallowRef({
    status: 'loading',
    isLoading: true,
    isSaving: false,
    chatId: props.payload.chatId,
    title: '',
    about: '',
    isBroadcast: false,
    isChannel: false,
    isForum: false,
    canChangeInfo: false,
    canChangeType: false,
    canManageInviteLinks: false,
    canDeleteChat: false,
    canInviteUsers: false,
    isAdmin: false,
    canChangeLocation: false,
    canChangeAppearance: false,
    channelColor: undefined,
    emojiStatus: undefined,
    locationAddress: '',
    locationLatitude: '',
    locationLongitude: '',
    locationValid: true,
    locationChanged: false,
    hasLocation: false,
    showTopics: false,
    topics: false,
    autotranslation: false,
    signatures: false,
    signatureProfiles: false,
    chatHistory: false
});
let saveButton;
let unsubscribe;
const emojiStatusAnchor = shallowRef();
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
const controller = createEditChatController({
    payload: props.payload,
    managers,
    onError: (error) => console.error('edit chat error', error)
});
const canSave = computed(() => canSaveEditChat(snapshot.value));
function onTitleInput(event) {
    controller.setTitle(event.target.value);
}
function onAboutInput(event) {
    controller.setAbout(event.target.value);
}
function onLocationAddressInput(event) {
    controller.setLocationAddress(event.target.value);
}
function onLocationLatitudeInput(event) {
    controller.setLocationLatitude(event.target.value);
}
function onLocationLongitudeInput(event) {
    controller.setLocationLongitude(event.target.value);
}
function clearLocation() {
    controller.clearLocation();
}
function updateChannelColor(event) {
    void controller.updateChannelColor(event.target.value);
}
function openChannelEmojiStatusPicker() {
    openEmojiStatusPicker({
        managers,
        anchorElement: emojiStatusAnchor.value,
        onUpdate: (emojiStatus) => controller.updateEmojiStatus(emojiStatus),
        peerId: snapshot.value.chat.id.toPeerId(true)
    });
}
function updateSaveButton() {
    if(!saveButton)
        return;
    saveButton.classList.toggle('hide', !canSave.value);
    saveButton.disabled = snapshot.value.isSaving || !canSave.value;
    saveButton.setAttribute('aria-label', t('Save'));
}
async function save() {
    if(!canSave.value)
        return;
    const saved = await controller.save();
    if(saved)
        props.tab.close();
}
function openInviteLinks() {
    var _a, _b;
    void ((_b = (_a = props.navigation) === null || _a === void 0 ? void 0 : _a.openInviteLinks) === null || _b === void 0 ? void 0 : _b.call(_a, props.payload.chatId));
}
function openChatType() {
    var _a, _b;
    if(snapshot.value.chatFull)
        void ((_b = (_a = props.navigation) === null || _a === void 0 ? void 0 : _a.openChatType) === null || _b === void 0 ? void 0 : _b.call(_a, props.payload.chatId, snapshot.value.chatFull));
}
function toggleTopics(value) {
    void controller.toggleTopics(value);
}
function toggleAutotranslation(value) {
    void controller.toggleAutotranslation(value);
}
function toggleSignatures(value) {
    void controller.toggleSignatures(value, snapshot.value.signatureProfiles);
}
function toggleProfiles(value) {
    void controller.toggleSignatures(snapshot.value.signatures, value);
}
function toggleHistory(value) {
    void controller.toggleChatHistory(value);
}
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
onMounted(() => {
    props.tab.container.classList.add('edit-peer-container', 'edit-group-container');
    saveButton = ButtonIcon('check blue', {noRipple: true});
    saveButton.dataset.testid = 'edit-chat-save';
    saveButton.addEventListener('click', () => void save());
    props.tab.header.append(saveButton);
    unsubscribe = controller.subscribe((nextSnapshot) => {
        snapshot.value = nextSnapshot;
        updateSaveButton();
    });
    void controller.load();
});
onBeforeUnmount(() => {
    unsubscribe === null || unsubscribe === void 0 ? void 0 : unsubscribe();
    saveButton === null || saveButton === void 0 ? void 0 : saveButton.remove();
    controller.dispose();
    props.tab.container.classList.remove('edit-peer-container', 'edit-group-container');
    lifecycle.dispose();
});
</script>

<template lang="pug">
div.edit-chat-tab(data-testid="edit-chat-tab" :data-ready="snapshot.status === 'ready'")
  .sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        .input-wrapper
          .input-field
            input.input-field-input(
              type="text"
              maxlength="255"
              name="chat-name"
              data-testid="edit-chat-title"
              :value="snapshot.title"
              :disabled="!snapshot.canChangeInfo"
              @input="onTitleInput"
            )
            .input-field-border
            label(for="chat-name") {{ t(snapshot.isBroadcast ? 'EnterChannelName' : 'CreateGroup.NameHolder') }}
          .input-field
            textarea.input-field-input(
              maxlength="255"
              name="chat-description"
              data-testid="edit-chat-about"
              :value="snapshot.about"
              :disabled="!snapshot.canChangeInfo"
              @input="onAboutInput"
            )
            .input-field-border
            label(for="chat-description") {{ t('DescriptionPlaceholder') }}
  .sidebar-left-section-container(v-if="snapshot.isChannel && snapshot.canChangeLocation")
    .sidebar-left-section
      .sidebar-left-section-content
        .sidebar-left-h2.sidebar-left-section-name {{ t('ChatLocation') }}
        .input-wrapper
          .input-field
            input.input-field-input(
              type="text"
              maxlength="255"
              name="chat-location-address"
              id="chat-location-address"
              data-testid="edit-chat-location-address"
              :value="snapshot.locationAddress"
              @input="onLocationAddressInput"
            )
            .input-field-border
            label(for="chat-location-address") {{ t('ChatLocationAddress') }}
          .input-field
            input.input-field-input(
              type="text"
              inputmode="decimal"
              name="chat-location-latitude"
              id="chat-location-latitude"
              data-testid="edit-chat-location-latitude"
              :value="snapshot.locationLatitude"
              @input="onLocationLatitudeInput"
            )
            .input-field-border
            label(for="chat-location-latitude") {{ t('ChatLocationLatitude') }}
          .input-field
            input.input-field-input(
              type="text"
              name="chat-location-longitude"
              id="chat-location-longitude"
              data-testid="edit-chat-location-longitude"
              :value="snapshot.locationLongitude"
              @input="onLocationLongitudeInput"
            )
            .input-field-border
            label(for="chat-location-longitude") {{ t('ChatLocationLongitude') }}
        .sidebar-left-section-caption(v-if="!snapshot.locationValid" data-testid="edit-chat-location-invalid") {{ t('ChatLocationInvalid') }}
        button.btn-primary.btn-transparent.danger(
          v-if="snapshot.hasLocation"
          type="button"
          data-testid="edit-chat-location-clear"
          @click="clearLocation"
        ) {{ t('ChatLocationClear') }}
  .sidebar-left-section-container(v-if="snapshot.isChannel && snapshot.canChangeAppearance")
    .sidebar-left-section
      .sidebar-left-section-content
        .sidebar-left-h2.sidebar-left-section-name {{ t('ChatAppearance') }}
        .row.row-with-padding.row-with-toggle
          .row-title-row.row-row
            .row-title {{ t('ChatColor') }}
          select(data-testid="edit-chat-color" :value="snapshot.channelColor === undefined ? '' : snapshot.channelColor" @change="updateChannelColor")
            option(value="") {{ t('ChatColorDefault') }}
            option(value="0") {{ t('ChatColorOption1') }}
            option(value="1") {{ t('ChatColorOption2') }}
            option(value="2") {{ t('ChatColorOption3') }}
            option(value="3") {{ t('ChatColorOption4') }}
            option(value="4") {{ t('ChatColorOption5') }}
            option(value="5") {{ t('ChatColorOption6') }}
            option(value="6") {{ t('ChatColorOption7') }}
        button.row.row-clickable.hover-effect.row-with-padding(
          ref="emojiStatusAnchor"
          type="button"
          data-testid="edit-chat-emoji-status"
          @click="openChannelEmojiStatusPicker"
        )
          .row-title-row.row-row
            .row-title {{ t('ChatEmojiStatus') }}
  .sidebar-left-section-container(v-if="snapshot.canChangeType || snapshot.canManageInviteLinks || snapshot.showTopics")
    .sidebar-left-section
      .sidebar-left-section-content
        button.row.row-clickable.hover-effect.row-with-padding(v-if="snapshot.canChangeType" type="button" data-testid="edit-chat-open-type" @click="openChatType")
          .row-title-row.row-row
            .row-title {{ t(snapshot.isBroadcast ? 'ChannelType' : 'GroupType') }}
        button.row.row-clickable.hover-effect.row-with-padding(v-if="snapshot.canManageInviteLinks" type="button" data-testid="edit-chat-open-invite-links" @click="openInviteLinks")
          .row-title-row.row-row
            .row-title {{ t('InviteLinks') }}
        label.row.row-with-padding.row-with-toggle(v-if="snapshot.showTopics")
          .row-title-row.row-row
            .row-title {{ t('Topics') }}
            label.checkbox-field.checkbox-field-toggle
              input.checkbox-field-input(type="checkbox" data-testid="edit-chat-topics" :checked="snapshot.topics" @change="toggleTopics($event.target.checked)")
              .checkbox-toggle
                .checkbox-toggle-circle
  .sidebar-left-section-container(v-if="snapshot.isChannel && snapshot.canInviteUsers && snapshot.isAdmin")
    .sidebar-left-section
      .sidebar-left-section-content
        button.row.row-clickable.hover-effect.row-with-padding(type="button" data-testid="edit-chat-open-administrators" @click="props.navigation?.openAdministrators?.(payload.chatId)")
          .row-title-row.row-row
            .row-title {{ t('PeerInfo.Administrators') }}
        button.row.row-clickable.hover-effect.row-with-padding(type="button" data-testid="edit-chat-open-members" @click="props.navigation?.openMembers?.(payload.chatId)")
          .row-title-row.row-row
            .row-title {{ t(snapshot.isBroadcast ? 'PeerInfo.Subscribers' : 'GroupMembers') }}
        button.row.row-clickable.hover-effect.row-with-padding(v-if="snapshot.isChannel" type="button" data-testid="edit-chat-open-removed" @click="props.navigation?.openRemovedUsers?.(payload.chatId)")
          .row-title-row.row-row
            .row-title {{ t('ChannelBlockedUsers') }}
  .sidebar-left-section-container(v-if="snapshot.isBroadcast")
    .sidebar-left-section
      .sidebar-left-section-content
        label.row.row-with-padding.row-with-toggle
          .row-title-row.row-row
            .row-title {{ t('ChannelAutotranslation') }}
            label.checkbox-field.checkbox-field-toggle
              input.checkbox-field-input(type="checkbox" data-testid="edit-chat-autotranslation" :checked="snapshot.autotranslation" @change="toggleAutotranslation($event.target.checked)")
              .checkbox-toggle
                .checkbox-toggle-circle
        label.row.row-with-padding.row-with-toggle
          .row-title-row.row-row
            .row-title {{ t('ChannelSignMessages') }}
            label.checkbox-field.checkbox-field-toggle
              input.checkbox-field-input(type="checkbox" data-testid="edit-chat-signatures" :checked="snapshot.signatures" @change="toggleSignatures($event.target.checked)")
              .checkbox-toggle
                .checkbox-toggle-circle
        label.row.row-with-padding.row-with-toggle(v-if="snapshot.signatures")
          .row-title-row.row-row
            .row-title {{ t('ChannelSignMessagesWithProfile') }}
            label.checkbox-field.checkbox-field-toggle
              input.checkbox-field-input(type="checkbox" data-testid="edit-chat-signature-profiles" :checked="snapshot.signatureProfiles" @change="toggleProfiles($event.target.checked)")
              .checkbox-toggle
                .checkbox-toggle-circle
  .sidebar-left-section-container(v-if="!snapshot.isBroadcast && snapshot.canChangeType")
    .sidebar-left-section
      .sidebar-left-section-content
        label.row.row-with-padding.row-with-toggle
          .row-title-row.row-row
            .row-title {{ t('ChatHistory') }}
            label.checkbox-field.checkbox-field-toggle
              input.checkbox-field-input(type="checkbox" data-testid="edit-chat-history" :checked="snapshot.chatHistory" @change="toggleHistory($event.target.checked)")
              .checkbox-toggle
                .checkbox-toggle-circle
  .sidebar-left-section-container(v-if="snapshot.canDeleteChat")
    .sidebar-left-section
      .sidebar-left-section-content
        button.btn-primary.btn-transparent.danger(type="button" data-testid="edit-chat-delete" @click="props.onDelete?.()") {{ t(snapshot.isBroadcast ? 'PeerInfo.DeleteChannel' : 'DeleteAndExitButton') }}
  .edit-chat-loading(v-if="snapshot.isLoading" data-testid="edit-chat-loading") {{ t('Loading') }}
</template>
