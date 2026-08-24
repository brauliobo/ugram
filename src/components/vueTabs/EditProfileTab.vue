<script setup lang="ts">
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {render} from 'solid-js/web';
import type {ConnectedBot, UserFull} from '@layer';
import type {AvatarEditPayload} from '@components/avatarEdit';
import type UsernamesSection from '@components/usernamesSection';
import type {UsernameInputField} from '@components/usernameInputField';
import type {ConfirmationPopupRejectReason} from '@components/confirmationPopup';
import type {LangPackKey} from '@lib/langPack';
import type {RootScopeEventSource} from '@/vue/adapters/rootScope';
import type {
  EditProfileAvatarEditor,
  EditProfileConnectedBotController,
  EditProfileConnectedBotState,
  EditProfileController,
  EditProfileData,
  EditProfileDraft,
  EditProfileLegacyWidgets,
  EditProfileManagers,
  EditProfileTabBridge,
  EditProfileTabPayload
} from '@components/vueTabs/editProfileModel';
import {
  createEditProfileConnectedBotController,
  createEditProfileController,
  isEditProfileDirty,
  loadEditProfileData
} from '@components/vueTabs/editProfileModel';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess, subscribeToRootScopeEvent} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import getPeerEditableUsername from '@appManagers/utils/peers/getPeerEditableUsername';
import rootScope from '@lib/rootScope';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import showPickUserPopup from '@components/popups/pickUser';
import showBirthdayPopup, {saveMyBirthday} from '@components/popups/birthday';
import {toastNew} from '@components/toast';
import {purchaseUsernameCaption} from '@components/sidebarLeft/tabs/purchaseUsernameCaption';
import {trackAvatarUpload} from '@stores/avatarUpload';
import {getHeavyAnimationPromise} from '@hooks/useHeavyAnimationCheck';
import placeCaretAtEnd from '@helpers/dom/placeCaretAtEnd';
import shake from '@helpers/dom/shake';

type FocusKey = 'first-name' | 'last-name' | 'username' | 'bio';

const props = defineProps<{
  tab: EditProfileTabBridge,
  payload: EditProfileTabPayload,
  managers?: EditProfileManagers,
  legacyWidgets?: EditProfileLegacyWidgets,
  openChatAutomation?: (connectedBot?: ConnectedBot.connectedBot) => void,
  confirmUnsaved?: () => Promise<boolean>,
  eventSource?: RootScopeEventSource,
  connectedBotTitle?: (connectedBot: ConnectedBot.connectedBot) => MaybePromise<string>
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = props.managers ? undefined : createManagerAccess(props.tab.managers);
const managers: EditProfileManagers = props.managers || {
  appUsersManager: managerAccess!.get('appUsersManager'),
  appProfileManager: managerAccess!.get('appProfileManager'),
  appBusinessManager: managerAccess!.get('appBusinessManager')
};
const data = shallowRef<EditProfileData>();
const firstName = ref('');
const lastName = ref('');
const bio = ref('');
const username = ref('');
const usernameVersion = ref(0);
const personalChannelId = ref<ChatId>(0);
const initialPersonalChannelId = ref<ChatId>(0);
const personalChannelTitle = ref('');
const hasBirthday = ref(false);
const hasAvatarPreview = ref(false);
const isLoading = ref(true);
const isSaving = ref(false);
const languageVersion = ref(0);
const connectedBotSnapshot = ref<EditProfileConnectedBotState>({loaded: false, failed: false});
const avatarHost = ref<HTMLDivElement>();
const usernameHost = ref<HTMLDivElement>();
const usernamesHost = ref<HTMLDivElement>();
const purchaseHost = ref<HTMLDivElement>();
const personalChannelTitleHost = ref<HTMLSpanElement>();
const chatAutomationTitleHost = ref<HTMLSpanElement>();
let controller: EditProfileController | undefined;
let connectedBotController: EditProfileConnectedBotController | undefined;
let avatarEditor: EditProfileAvatarEditor | undefined;
let avatarPreviewDispose: VoidFunction | undefined;
let avatarPreviewHost: HTMLDivElement | undefined;
let uploadAvatar: AvatarEditPayload | undefined;
let usernameInput: UsernameInputField | undefined;
let usernamesSection: UsernamesSection | undefined;
let purchaseCaption: {element: HTMLElement, setUsername: (username?: string) => void} | undefined;

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function currentDraft(): EditProfileDraft {
  return {
    firstName: firstName.value,
    lastName: lastName.value,
    bio: bio.value
  };
}

function setFirstName(event: Event) {
  firstName.value = (event.target as HTMLInputElement).value;
}

function setLastName(event: Event) {
  lastName.value = (event.target as HTMLInputElement).value;
}

function setBio(event: Event) {
  bio.value = (event.target as HTMLTextAreaElement).value;
}

const usernameChanged = computed(() => {
  usernameVersion.value;
  return !!usernameInput?.isValidToChange();
});
const personalChannelChanged = computed(() => personalChannelId.value !== initialPersonalChannelId.value);
const isDirty = computed(() => !!data.value && isEditProfileDirty(
  currentDraft(),
  data.value,
  usernameChanged.value,
  personalChannelChanged.value,
  hasAvatarPreview.value
));
const canSave = computed(() => isDirty.value && !isLoading.value && !isSaving.value);

function replacePeerTitle(host: HTMLSpanElement | undefined, element: HTMLElement) {
  host?.replaceChildren(element);
}

async function updatePersonalChannelTitle() {
  const channelId = personalChannelId.value;
  if(!channelId) {
    personalChannelTitle.value = t('EditProfile.PersonalChannel.Add');
    personalChannelTitleHost.value?.replaceChildren();
    return;
  }

  const title = await wrapPeerTitle({peerId: channelId.toPeerId(true)});
  if(channelId !== personalChannelId.value || lifecycle.disposed) return;

  personalChannelTitle.value = title.textContent || '';
  replacePeerTitle(personalChannelTitleHost.value, title);
}

async function updateConnectedBotTitle(bot?: ConnectedBot.connectedBot) {
  if(!bot) {
    chatAutomationTitleHost.value?.replaceChildren();
    return;
  }

  const title = props.connectedBotTitle ?
    document.createTextNode(await props.connectedBotTitle(bot)) :
    await wrapPeerTitle({peerId: (bot.bot_id as UserId).toPeerId(false)});
  if(lifecycle.disposed || connectedBotSnapshot.value.bot !== bot) return;
  chatAutomationTitleHost.value?.replaceChildren(title);
}

async function mountAvatar() {
  if(props.legacyWidgets?.avatarEditor) {
    avatarEditor = props.legacyWidgets.avatarEditor;
    avatarEditor.onChange = (payload) => {
      uploadAvatar = payload;
      hasAvatarPreview.value = true;
    };
    avatarHost.value?.append(avatarEditor.container);
    hasAvatarPreview.value = !!avatarEditor.getUpload();
    return;
  }

  const [{default: AvatarEdit}, {AvatarNewTsx}, {default: SolidJSHotReloadGuardProvider}] = await Promise.all([
    import('@components/avatarEdit'),
    import('@components/avatarNew'),
    import('@lib/solidjs/hotReloadGuardProvider')
  ]);
  if(lifecycle.disposed || !avatarHost.value) return;

  const editor = new AvatarEdit((payload) => {
    if(lifecycle.disposed) return;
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
}

async function mountUsernameControls(loaded: EditProfileData) {
  const {UsernameInputField} = await import('@components/usernameInputField');
  if(lifecycle.disposed || !usernameHost.value) return;

  const field = new UsernameInputField({
    label: 'EditProfile.Username.Label',
    name: 'username',
    plainText: true,
    listenerSetter: props.tab.listenerSetter,
    onChange: () => {
      if(!usernameInput) return;
      username.value = usernameInput.value;
      usernameVersion.value++;
      purchaseCaption?.setUsername(
        usernameInput.error?.type === 'USERNAME_PURCHASE_AVAILABLE' ? usernameInput.value : undefined
      );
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
  purchaseHost.value?.append(caption.element);

  if(props.legacyWidgets?.mountUsernamesSection === false || !usernamesHost.value) return;

  const {default: UsernamesSection} = await import('@components/usernamesSection');
  if(lifecycle.disposed) return;

  usernamesSection = new UsernamesSection({
    peerId: rootScope.myId,
    peer: loaded.user,
    listenerSetter: props.tab.listenerSetter,
    usernameInputField: field,
    middleware: props.tab.middlewareHelper.get()
  });
  usernamesHost.value.append(usernamesSection.container);
}

async function openPersonalChannelPicker() {
  let channelIds: ChatId[];
  try {
    channelIds = await managers.appProfileManager.getAdminedPersonalChannels();
  } catch(error) {
    console.error('getAdminedPersonalChannels error:', error);
    toastNew({langPackKey: 'Error.AnError'});
    return;
  }

  if(!channelIds.length && !personalChannelId.value) {
    toastNew({langPackKey: 'EditProfile.PersonalChannel.NoChannels'});
    return;
  }

  const peerIds = channelIds.map((id) => id.toPeerId(true));
  showPickUserPopup({
    titleLangKey: 'EditProfile.PersonalChannel.PickerTitle',
    peerType: ['custom'],
    getMoreCustom: async() => ({result: peerIds, isEnd: true}),
    noSearch: true,
    onSelect: (chosen) => {
      const nextId = chosen[0].peerId.toChatId();
      if(nextId === personalChannelId.value) return;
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
}

async function openChatAutomation() {
  if(connectedBotSnapshot.value.failed) {
    await connectedBotController?.load(managers.appBusinessManager.getConnectedBot(true));
    if(!connectedBotSnapshot.value.loaded) {
      toastNew({langPackKey: 'Error.AnError'});
      return;
    }
  }

  if(!connectedBotSnapshot.value.loaded) return;
  if(props.openChatAutomation) {
    props.openChatAutomation(connectedBotSnapshot.value.bot);
    return;
  }

  const {AppChatAutomationTab} = await import('@components/solidJsTabs/tabs');
  if(!lifecycle.disposed) {
    void props.tab.slider.createTab(AppChatAutomationTab).open({connectedBot: connectedBotSnapshot.value.bot});
  }
}

async function addBirthday() {
  await showBirthdayPopup({
    onSave: async(date) => {
      if(await saveMyBirthday(date)) {
        hasBirthday.value = true;
        return true;
      }

      return false;
    }
  });
}

async function save() {
  if(!controller || !data.value || !canSave.value) return;

  isSaving.value = true;
  try {
    await controller.save({
      draft: currentDraft(),
      username: username.value,
      usernameChanged: usernameChanged.value,
      personalChannelId: personalChannelId.value,
      uploadAvatar: uploadAvatar || avatarEditor?.getUpload()
    });
  } finally {
    isSaving.value = false;
  }
}

async function confirmClose() {
  if(!isDirty.value) return;
  if(props.confirmUnsaved) return props.confirmUnsaved();

  const {default: confirmationPopup} = await import('@components/confirmationPopup');
  if(lifecycle.disposed) return;

  const saveButton = {langKey: 'Save' as const};
  try {
    await confirmationPopup({
      titleLangKey: 'UnsavedChanges',
      descriptionLangKey: 'UnsavedChangesDescription',
      button: saveButton,
      buttons: [saveButton, {isCancel: true, langKey: 'Discard'}],
      rejectWithReason: true
    });
  } catch(reason) {
    if(reason as ConfirmationPopupRejectReason === 'closed') throw new Error();
    return;
  }

  await save();
  return true;
}

function focusRequestedField() {
  const focusOn = props.payload.focusOn as FocusKey | 'set-photo' | undefined;
  if(!focusOn) return;

  void getHeavyAnimationPromise().then(() => {
    const focusMap: Record<FocusKey, HTMLElement | undefined> = {
      'first-name': document.querySelector('[data-testid="edit-profile-first-name"]') as HTMLElement,
      'last-name': document.querySelector('[data-testid="edit-profile-last-name"]') as HTMLElement,
      username: usernameInput?.input,
      bio: document.querySelector('[data-testid="edit-profile-bio"]') as HTMLElement
    };
    const target = focusMap[focusOn as FocusKey];
    if(target) {
      placeCaretAtEnd(target);
    } else if(focusOn === 'set-photo' && avatarEditor) {
      shake(avatarEditor.container);
    }
  });
}

async function initialize() {
  const loaded = await loadEditProfileData(props.payload);
  if(lifecycle.disposed) return;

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
    onAvatarUpload: ({file, video}) => trackAvatarUpload(rootScope.myId, {file, video}),
    onError: (error) => {
      console.error('edit profile error', error);
      toastNew({langPackKey: 'Error.AnError'});
    }
  });
  isLoading.value = false;
  void updatePersonalChannelTitle();
  await nextTick();
  await Promise.all([mountAvatar(), mountUsernameControls(loaded)]);
  focusRequestedField();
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
  const onConnectedBotUpdate = (bot: ConnectedBot.connectedBot | undefined) => {
    connectedBotController?.update(bot);
  };
  subscribeToRootScopeEvent('chat_automation_update', onConnectedBotUpdate, lifecycle, props.eventSource);
  props.tab.setConfirmationGuard(confirmClose);
  void initialize().catch((error) => {
    if(lifecycle.disposed) return;
    isLoading.value = false;
    console.error('load edit profile error', error);
    toastNew({langPackKey: 'Error.AnError'});
  });
});

onBeforeUnmount(() => {
  props.tab.setConfirmationGuard();
  controller?.dispose();
  connectedBotController?.dispose();
  avatarPreviewDispose?.();
  usernamesSection?.container.remove();
  usernameInput = undefined;
  purchaseCaption?.element.remove();
  avatarEditor?.clear();
  avatarEditor?.container.remove();
  props.tab.container.classList.remove('edit-profile-container');
  lifecycle.dispose();
});
</script>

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
