<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {render} from 'solid-js/web';
import type UsernamesSection from '@components/usernamesSection';
import type {UsernameInputField} from '@components/usernameInputField';
import type {AppEditBotTab} from '@components/solidJsTabs/tabs';
import type {AvatarEditPayload} from '@components/avatarEdit';
import {getIconContent} from '@components/icon';
import {toastNew} from '@components/toast';
import getPeerEditableUsername from '@appManagers/utils/peers/getPeerEditableUsername';
import type {LangPackKey} from '@lib/langPack';
import wrapUrl from '@lib/richTextProcessor/wrapUrl';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import type {
  EditBotAvatarEditor,
  EditBotData,
  EditBotDraft,
  EditBotLegacyWidgets,
  EditBotManagers,
  EditBotPayload,
  EditBotTabBridge,
  EditBotController
} from '@components/vueTabs/editBotModel';
import {
  createEditBotController,
  isEditBotDirty,
  loadEditBotData
} from '@components/vueTabs/editBotModel';

const props = defineProps<{
  tab: EditBotTabBridge,
  payload: EditBotPayload,
  managers?: EditBotManagers,
  legacyWidgets?: EditBotLegacyWidgets
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = props.managers ? undefined : createManagerAccess(props.tab.managers);
const managers: EditBotManagers = props.managers || {
  appUsersManager: managerAccess!.get('appUsersManager'),
  appProfileManager: managerAccess!.get('appProfileManager'),
  appCommunitiesManager: managerAccess!.get('appCommunitiesManager')
};
const data = shallowRef<EditBotData>();
const firstName = ref('');
const about = ref('');
const username = ref('');
const initialUsername = ref('');
const usernameStateVersion = ref(0);
const hasAvatarPreview = ref(false);
const isLoading = ref(true);
const isSaving = ref(false);
const languageVersion = ref(0);
const avatarHost = ref<HTMLDivElement>();
const usernameHost = ref<HTMLDivElement>();
const usernamesHost = ref<HTMLDivElement>();
const purchaseHost = ref<HTMLDivElement>();
const communityHost = ref<HTMLDivElement>();
let controller: EditBotController | undefined;
let avatarEditor: EditBotAvatarEditor | undefined;
let avatarPreviewDispose: VoidFunction | undefined;
let avatarPreviewHost: HTMLDivElement | undefined;
let usernameInput: UsernameInputField | undefined;
let usernamesSection: UsernamesSection | undefined;
let purchaseCaption: {
  element: HTMLElement,
  setUsername: (username?: string) => void
} | undefined;
let communityDispose: VoidFunction | undefined;
let uploadAvatar: AvatarEditPayload | undefined;

const botFatherButtons: Array<{
  suffix?: string,
  icon: Icon,
  text: LangPackKey
}> = [{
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

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

async function loadPurchaseCaption() {
  const {purchaseUsernameCaption} = await import('@components/sidebarLeft/tabs/purchaseUsernameCaption');
  if(lifecycle.disposed) return;

  purchaseCaption = purchaseUsernameCaption();
  purchaseHost.value?.append(purchaseCaption.element);
}

const usernameChanged = computed(() => {
  usernameStateVersion.value;
  return !!usernameInput?.isValidToChange();
});

const isDirty = computed(() => {
  if(!data.value) return false;

  return isEditBotDirty(
    {firstName: firstName.value, about: about.value},
    data.value,
    usernameChanged.value,
    hasAvatarPreview.value
  );
});

const canSave = computed(() => isDirty.value && !isLoading.value && !isSaving.value);

function currentDraft(): EditBotDraft {
  return {
    firstName: firstName.value,
    about: about.value
  };
}

function botFatherUrl(suffix?: string) {
  return wrapUrl('t.me/botfather?start=' + initialUsername.value + (suffix ? '-' + suffix : '')).url;
}

function botFatherOnclick(suffix?: string) {
  const wrapped = wrapUrl('t.me/botfather?start=' + initialUsername.value + (suffix ? '-' + suffix : ''));
  return wrapped.onclick ? wrapped.onclick + '(this)' : undefined;
}

function iconContent(icon: Icon) {
  return getIconContent(icon);
}

async function mountAvatar(loaded: EditBotData) {
  if(props.legacyWidgets?.avatarEditor) {
    avatarEditor = props.legacyWidgets.avatarEditor;
    avatarHost.value?.append(avatarEditor.container);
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
    avatarPreviewDispose?.();
    avatarPreviewDispose = undefined;
    avatarPreviewHost?.replaceChildren();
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
}

async function mountUsernameControls(loaded: EditBotData) {
  const {UsernameInputField} = await import('@components/usernameInputField');
  if(lifecycle.disposed || !usernameHost.value) return;

  const field = new UsernameInputField({
    label: 'Username',
    name: 'username',
    plainText: true,
    listenerSetter: props.tab.listenerSetter,
    onChange: () => {
      if(!usernameInput) return;

      username.value = usernameInput.value;
      usernameStateVersion.value++;
      purchaseCaption?.setUsername(
        usernameInput.error?.type === 'USERNAME_PURCHASE_AVAILABLE' ?
          usernameInput.value :
          undefined
      );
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

  if(props.legacyWidgets?.mountUsernamesSection === false || !usernamesHost.value) return;

  const {default: UsernamesSection} = await import('@components/usernamesSection');
  if(lifecycle.disposed) return;

  const section = new UsernamesSection({
    peerId: loaded.peerId,
    peer: loaded.user,
    listenerSetter: props.tab.listenerSetter,
    usernameInputField: field,
    middleware: props.tab.middlewareHelper.get()
  });
  usernamesSection = section;
  usernamesHost.value.append(section.container);
}

async function mountCommunity(loaded: EditBotData) {
  if(props.legacyWidgets?.mountCommunity === false ||
    !loaded.user.pFlags.bot || !loaded.user.pFlags.bot_can_edit || !communityHost.value) {
    return;
  }

  const [{default: CommunitySection}, {default: SolidJSHotReloadGuardProvider}] = await Promise.all([
    import('@components/communities/editBotCommunitySection'),
    import('@lib/solidjs/hotReloadGuardProvider')
  ]);
  if(lifecycle.disposed || !communityHost.value) return;

  const legacyTab = props.tab as unknown as InstanceType<typeof AppEditBotTab>;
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
}

async function load() {
  const loaded = await loadEditBotData(props.payload, managers);
  if(lifecycle.disposed) return;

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
      toastNew({langPackKey: 'Error.AnError'});
    }
  });
  isLoading.value = false;

  void Promise.all([
    mountAvatar(loaded),
    mountUsernameControls(loaded),
    mountCommunity(loaded),
    loadPurchaseCaption()
  ]).catch((error) => {
    if(!lifecycle.disposed) console.error('edit bot legacy widget error', error);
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
      uploadAvatar: uploadAvatar || avatarEditor?.getUpload()
    });
  } finally {
    isSaving.value = false;
  }
}

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

onMounted(() => {
  props.tab.container.classList.add('edit-profile-container');
  void load().catch((error) => {
    if(lifecycle.disposed) return;

    console.error('load edit bot error', error);
    isLoading.value = false;
  });
});

onBeforeUnmount(() => {
  controller?.dispose();
  avatarPreviewDispose?.();
  communityDispose?.();
  usernamesSection?.container.remove();
  usernameInput = undefined;
  avatarEditor?.clear();
  avatarEditor?.container.remove();
  purchaseCaption?.element.remove();
  props.tab.container.classList.remove('edit-profile-container');
  lifecycle.dispose();
});
</script>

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
