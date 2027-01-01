<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import {i18n} from '@lib/langPack';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import Fab from '@/vue/common/buttons/Fab.vue';
import Row from '@/vue/common/layout/Row.vue';
import CreationAvatarEditor from '@components/vueTabs/CreationAvatarEditor.vue';
import creationStyles from '@components/vueTabs/creationTabs.module.scss';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import SessionPeerTitle from '@components/vueTabs/SessionPeerTitle.vue';
import {createNewGroupController, validateNewGroupFields} from '@components/vueTabs/newGroupModel';
import {handleChannelsTooMuch} from '@components/popups/channelsTooMuch';
import {appImManager} from '@lib/appImManagerInstance';
import backend from '@backend';

const props = defineProps({
  tab: {type: Object, required: true},
  payload: {type: Object, required: true},
  navigation: {type: Object, required: false},
  handleChannelsTooMuch: {type: Function, required: false},
  handleMissingInvitees: {type: Function, required: false},
  avatarEditor: {type: Object, required: false},
  geocoder: {type: Function, required: false},
  geolocation: {type: Object, required: false},
  reportError: {type: Function, required: false}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();

const peerIds = props.payload.peerIds || [];
const isGeoChat = !!props.payload.isGeoChat;
const asChannel = !!props.payload.asChannel;
const title = ref(props.payload.title || '');
const address = ref('');
const latitude = ref();
const longitude = ref();
const members = ref([]);
const languageVersion = ref(0);
const avatar = ref();
const titleInput = ref();
const isLocating = ref(false);
const locationError = ref('');
const memberLoadError = ref(false);
const snapshot = ref({submitting: false, error: undefined});
let titleDirty = false;
let unsubscribe;

function onTitleInput() {
  titleDirty = true;
  controller.clearError();
}

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

const validation = computed(() => validateNewGroupFields(
  title.value,
  isGeoChat,
  address.value,
  latitude.value,
  longitude.value
));
const errorText = computed(() => snapshot.value.error || memberLoadError.value ? t('Error.AnError') : '');

async function defaultGeocoder(currentLatitude, currentLongitude) {
  const params = new URLSearchParams({
    lat: String(currentLatitude),
    lon: String(currentLongitude),
    format: 'json',
    addressdetails: '1',
    'accept-language': document.documentElement.lang || 'en'
  });
  const response = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`);
  if(!response.ok)
    throw new Error(`Reverse geocoding failed: ${response.status}`);
  const data = await response.json();
  return data.display_name;
}

function startLocating() {
  const geolocation = props.geolocation || navigator.geolocation;
  if(!isGeoChat || !geolocation)
    return;
  isLocating.value = true;
  locationError.value = '';
  address.value = t('Loading');
  geolocation.getCurrentPosition(async(position) => {
    latitude.value = position.coords.latitude;
    longitude.value = position.coords.longitude;
    try {
      address.value = await (props.geocoder || defaultGeocoder)(latitude.value, longitude.value);
    } catch(error) {
      console.error('new group geocoder error', error);
      address.value = '';
      locationError.value = t('Error.AnError');
    } finally {
      isLocating.value = false;
    }
  }, () => {
    isLocating.value = false;
    latitude.value = undefined;
    longitude.value = undefined;
    address.value = '';
    locationError.value = t('Error.AnError');
  });
}

function getLimitHandler() {
  if(props.handleChannelsTooMuch)
    return props.handleChannelsTooMuch;
  return handleChannelsTooMuch;
}

function getMissingInviteesHandler() {
  if(props.handleMissingInvitees)
    return props.handleMissingInvitees;
  return (chatId, missingInvitees) => import('@components/addChatUsers')
    .then(({handleMissingInvitees}) => handleMissingInvitees(chatId, missingInvitees));
}

async function openChat(chatId) {
  if(props.navigation) {
    await props.navigation.openChat(chatId);
    return;
  }
  await appImManager.setInnerPeer({peerId: chatId.toPeerId(true)});
}

const controller = createNewGroupController({
  handleChannelsTooMuch: getLimitHandler(),
  navigation: {openChat},
  onCreate: props.payload.onCreate,
  close: () => props.tab.close(),
  openAfter: props.payload.openAfter ?? true,
  handleMissingInvitees: getMissingInviteesHandler(),
  onError: (error) => (props.reportError || console.error)('create group error', error)
});

async function submit() {
  if(!validation.value.canSubmit || snapshot.value.submitting)
    return;
  await controller.submit({
    title: title.value,
    userIds: peerIds.map((peerId) => peerId.toUserId()),
    uploadAvatar: avatar.value?.getUpload(),
    isGeoChat,
    latitude: latitude.value,
    longitude: longitude.value,
    address: address.value,
    asChannel
  });
}

async function loadMembers() {
  try {
    members.value = await Promise.all(peerIds.map((peerId) => backend.peers.get(peerId)));
    if(props.payload.title || !members.value.length || members.value.length >= 5)
      return;
    const self = await backend.users.getSelf();
    if(lifecycle.disposed || titleDirty || props.payload.title || title.value)
      return;
    const names = members.value
      .map((user) => [backend.model.peer.firstName(user), backend.model.peer.lastName(user), user.username].find(Boolean))
      .filter(Boolean);
    title.value = names.length ? `${backend.model.peer.firstName(self)} & ${names.join(', ')}` : '';
    await nextTick();
    if(!lifecycle.disposed && !titleDirty) {
      titleInput.value?.select();
    }
  } catch(error) {
    memberLoadError.value = true;
    console.error('new group members error', error);
  }
}

i18nAdapter.subscribe(() => languageVersion.value++, lifecycle);
onMounted(() => {
  props.tab.container.classList.add('new-group-container');
  if(isGeoChat) {
    props.tab.title.replaceChildren(i18n('NearbyCreateGroup'));
    startLocating();
  }
  unsubscribe = controller.subscribe((next) => snapshot.value = next);
  void loadMembers();
  void nextTick(() => titleInput.value?.focus());
});
onBeforeUnmount(() => {
  unsubscribe?.();
  controller.dispose();
  props.tab.container.classList.remove('new-group-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.new-group-tab(:class="creationStyles.root" data-testid="new-group-tab" :aria-busy="snapshot.submitting || isLocating")
  section.sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content(:class="creationStyles.content")
        CreationAvatarEditor(
          v-if="backend.supports('chats.admin')"
          ref="avatar"
          data-testid="new-group-avatar"
          :editor="avatarEditor"
          :label="t('ChatAutomation.EditPhoto')"
        )
        .input-wrapper
          .input-field
            input#new-group-name.input-field-input(
              ref="titleInput"
              type="text"
              autocomplete="off"
              required
              maxlength="128"
              data-testid="new-group-name"
              v-model="title"
              :class="{'is-empty': !title, error: title && !validation.titleValid}"
              :aria-invalid="!!title && !validation.titleValid"
              @input="onTitleInput"
              @keydown.enter.prevent="submit"
            )
            .input-field-border
            label(for="new-group-name") {{ t('CreateGroup.NameHolder') }}
          .input-field(v-if="isGeoChat")
            input#new-group-location.input-field-input(
              type="text"
              readonly
              data-testid="new-group-location"
              :value="address"
              :aria-busy="isLocating"
              :aria-invalid="!!locationError"
            )
            .input-field-border
            label(for="new-group-location") {{ t('ChatLocation') }}
            button.creation-location-retry(v-if="locationError" type="button" data-testid="new-group-location-retry" @click="startLocating") {{ locationError }}
      .sidebar-left-section-caption.sidebar-left-section-content(v-if="isGeoChat") {{ t('NearbyCreateGroup') }}
  section.sidebar-left-section-container(v-if="members.length")
    .sidebar-left-section
      .sidebar-left-section-content
        .sidebar-left-h2.sidebar-left-section-name {{ t('Members', [members.length]) }}
        Row.new-group-member(
          v-for="member in members"
          :key="member.id"
          single-line
          test-id="new-group-member"
        )
          template(#leading="")
            SessionAvatar(:peer-id="member.id.toPeerId(false)" :size="40" :middleware="props.tab.middleware")
          .new-group-member-title
            SessionPeerTitle(:peer-id="member.id.toPeerId(false)")
          .new-group-member-subtitle(v-if="member.username") @{{ member.username }}
  p(v-if="errorText" :class="creationStyles.error" role="alert" data-testid="new-group-error") {{ errorText }}
  Teleport(:to="props.tab.content")
    Fab(
      v-if="validation.canSubmit"
      :class="creationStyles.next"
      icon="arrow_next"
      :aria-label="t('PasscodeLock.Next')"
      :busy="snapshot.submitting"
      test-id="new-group-next"
      @click="submit"
    )
</template>

<style scoped>
.new-group-member-title {
  font-size: var(--ds-text-xl);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-snug);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.new-group-member-subtitle {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-snug);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.creation-location-retry {
  color: var(--danger-color);
  display: block;
  margin-block-start: var(--ds-space-2);
  padding: 0;
  border: 0;
  background: none;
  text-align: start;
}
</style>
