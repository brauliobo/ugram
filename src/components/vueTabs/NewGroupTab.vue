<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var _a;
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import ButtonCorner from '@components/buttonCorner';
import { i18n } from '@lib/langPack';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import SessionPeerTitle from '@components/vueTabs/SessionPeerTitle.vue';
import { createAdapterLifecycle, createI18nAdapter, createManagerAccess } from '@/vue/adapters';
import { createNewGroupController, validateNewGroupFields } from '@components/vueTabs/newGroupModel';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    managers: { type: Object, required: false },
    navigation: { type: Object, required: false },
    handleChannelsTooMuch: { type: Function, required: false },
    handleMissingInvitees: { type: Function, required: false },
    avatarEditor: { type: Object, required: false },
    geocoder: { type: Function, required: false }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = createManagerAccess();
const managers = props.managers || {
    chats: managerAccess.get('appChatsManager'),
    users: managerAccess.get('appUsersManager')
};
const title = ref(props.payload.title || '');
const address = ref('');
const latitude = ref();
const longitude = ref();
const members = ref([]);
const languageVersion = ref(0);
const avatarHost = ref();
const isLocating = ref(false);
const locationError = ref('');
const isSubmitting = ref(false);
let nextButton;
let uploadAvatar;
let avatarEditor = props.avatarEditor;
const isGeoChat = !!props.payload.isGeoChat;
const asChannel = !!props.payload.asChannel;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
const validation = computed(() => validateNewGroupFields(title.value, isGeoChat, address.value, latitude.value, longitude.value));
function updateNextButton() {
    if (!nextButton)
        return;
    nextButton.classList.toggle('is-visible', validation.value.canSubmit);
    nextButton.classList.toggle('hide', !validation.value.canSubmit);
    nextButton.disabled = !validation.value.canSubmit || isSubmitting.value;
}
function updateTitleForLocation() {
    if (isGeoChat) {
        props.tab.title.replaceChildren(i18n('NearbyCreateGroup'));
    }
}
function defaultGeocoder(currentLatitude, currentLongitude) {
    return __awaiter(this, void 0, void 0, function* () {
        const params = new URLSearchParams({
            lat: String(currentLatitude),
            lon: String(currentLongitude),
            format: 'json',
            addressdetails: '1',
            'accept-language': 'en'
        });
        const response = yield fetch(`https://nominatim.openstreetmap.org/reverse?${params}`);
        const data = yield response.json();
        return data.display_name;
    });
}
function startLocating() {
    if (!isGeoChat || !navigator.geolocation)
        return;
    isLocating.value = true;
    address.value = t('Loading');
    navigator.geolocation.getCurrentPosition((position) => {
        latitude.value = position.coords.latitude;
        longitude.value = position.coords.longitude;
        const geocoder = props.geocoder || defaultGeocoder;
        void geocoder(latitude.value, longitude.value)
            .then((value) => {
            address.value = value;
            locationError.value = '';
        })
            .catch(() => {
            address.value = '';
            locationError.value = 'An error has occurred. Please retry later.';
        })
            .finally(() => {
            isLocating.value = false;
        });
    }, (error) => {
        isLocating.value = false;
        latitude.value = undefined;
        longitude.value = undefined;
        address.value = '';
        locationError.value = error.code === 1 ?
            'Location permission denied. Please retry later.' :
            'An error has occurred. Please retry later.';
    });
}
function getLimitHandler() {
    if (props.handleChannelsTooMuch)
        return props.handleChannelsTooMuch;
    return (getPromise) => import('@components/popups/channelsTooMuch')
        .then(({ handleChannelsTooMuch }) => handleChannelsTooMuch(getPromise));
}
function getMissingInviteesHandler() {
    if (props.handleMissingInvitees)
        return props.handleMissingInvitees;
    return (chatId, missingInvitees) => import('@components/addChatUsers')
        .then(({ handleMissingInvitees }) => handleMissingInvitees(chatId, missingInvitees));
}
function openChat(chatId) {
    return __awaiter(this, void 0, void 0, function* () {
        if (props.navigation) {
            yield props.navigation.openChat(chatId);
            return;
        }
        const { default: appImManager } = yield import('@lib/appImManager');
        yield appImManager.setInnerPeer({ peerId: chatId.toPeerId(true) });
    });
}
const controller = createNewGroupController({
    managers: managers.chats,
    handleChannelsTooMuch: getLimitHandler(),
    navigation: { openChat },
    onCreate: props.payload.onCreate,
    close: () => props.tab.close(),
    openAfter: (_a = props.payload.openAfter) !== null && _a !== void 0 ? _a : true,
    handleMissingInvitees: getMissingInviteesHandler(),
    onError: (error) => console.error('createGroup error', error)
});
function submit() {
    return __awaiter(this, void 0, void 0, function* () {
        if (isSubmitting.value)
            return;
        isSubmitting.value = true;
        try {
            yield controller.submit({
                title: title.value,
                userIds: props.payload.peerIds.map((peerId) => peerId.toUserId()),
                uploadAvatar: avatarEditor === null || avatarEditor === void 0 ? void 0 : avatarEditor.getUpload(),
                isGeoChat,
                latitude: latitude.value,
                longitude: longitude.value,
                address: address.value,
                asChannel
            });
        }
        finally {
            isSubmitting.value = false;
            updateNextButton();
        }
    });
}
function loadMembers() {
    return __awaiter(this, void 0, void 0, function* () {
        members.value = yield Promise.all(props.payload.peerIds.map((peerId) => managers.users.getUser(peerId.toUserId())));
        if (props.payload.title || !members.value.length || members.value.length >= 5)
            return;
        const self = yield managers.users.getSelf();
        const names = members.value.map((user) => [user.first_name, user.last_name, user.username].find(Boolean)).filter(Boolean);
        names.unshift(self.first_name);
        if (names.length > 1)
            names[0] = `${names[0]} & ${names.splice(1, 1)[0]}`;
        title.value = names.join(', ');
    });
}
watch([validation, isSubmitting, languageVersion], updateNextButton, { immediate: true });
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
onMounted(() => {
    var _a;
    props.tab.container.classList.add('new-group-container');
    updateTitleForLocation();
    if (avatarEditor) {
        (_a = avatarHost.value) === null || _a === void 0 ? void 0 : _a.append(avatarEditor.container);
    }
    else {
        void import('@components/avatarEdit').then(({ default: AvatarEdit }) => {
            var _a;
            if (lifecycle.disposed)
                return;
            const editor = new AvatarEdit((payload) => {
                uploadAvatar = payload;
            });
            avatarEditor = {
                container: editor.container,
                clear: () => editor.clear(),
                getUpload: () => uploadAvatar
            };
            (_a = avatarHost.value) === null || _a === void 0 ? void 0 : _a.append(editor.container);
        });
    }
    nextButton = ButtonCorner({ icon: 'arrow_next' });
    nextButton.dataset.testid = 'new-group-next';
    nextButton.addEventListener('click', () => void submit());
    props.tab.content.append(nextButton);
    updateNextButton();
    if (isGeoChat)
        startLocating();
    void loadMembers().catch((error) => console.error('new group members error', error));
});
onBeforeUnmount(() => {
    controller.dispose();
    avatarEditor === null || avatarEditor === void 0 ? void 0 : avatarEditor.clear();
    avatarEditor === null || avatarEditor === void 0 ? void 0 : avatarEditor.container.remove();
    nextButton === null || nextButton === void 0 ? void 0 : nextButton.remove();
    props.tab.container.classList.remove('new-group-container');
    lifecycle.dispose();
});</script>

<template lang="pug">
div.new-group-tab(data-testid="new-group-tab" :aria-busy="isSubmitting")
  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          div.avatar-edit-host(ref="avatarHost" data-testid="new-group-avatar")
          .input-wrapper
            .input-field
              input.input-field-input(
                id="new-group-name"
                type="text"
                autocomplete="off"
                required
                maxlength="128"
                data-testid="new-group-name"
                v-model="title"
                :class="{'is-empty': !title, error: title && !validation.titleValid}"
                :aria-invalid="title && !validation.titleValid"
              )
              .input-field-border
              label(for="new-group-name") {{ t('CreateGroup.NameHolder') }}
            .input-field(:class="{hide: !isGeoChat}")
              input.input-field-input(
                id="new-group-location"
                type="text"
                readonly
                data-testid="new-group-location"
                :value="address"
                :aria-busy="isLocating"
                :aria-invalid="!!locationError"
              )
              .input-field-border
              label(for="new-group-location") {{ t('ChatLocation') }}
              .input-field-error(v-if="locationError") {{ locationError }}
      .sidebar-left-section-caption.sidebar-left-section-content(v-if="isGeoChat") {{ t('NearbyCreateGroup') }}
  .sidebar-left-section-container(v-if="members.length")
    .sidebar-left-section
      .sidebar-left-section-content
        .sidebar-left-h2.sidebar-left-section-name {{ t('Members') }}
        .row.row-with-padding(v-for="member in members" :key="member.id" data-testid="new-group-member")
          .row-media.row-media-40
            SessionAvatar(:peer-id="member.id.toPeerId(false)" :size="40" :middleware="props.tab.middleware")
          .row-title-row.row-row
            .row-title
              SessionPeerTitle(:peer-id="member.id.toPeerId(false)")
            .row-subtitle(v-if="member.username") @{{ member.username }}
</template>
