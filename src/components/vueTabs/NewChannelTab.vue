<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import type {AvatarEditPayload} from '@components/avatarEdit';
import type {SliderSuperTab} from '@components/slider';
import ButtonCorner from '@components/buttonCorner';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import type {
  NewChannelLimitHandler,
  NewChannelAvatarEditor,
  NewChannelManagers,
  NewChannelNavigation,
  NewChannelTabBridge,
  NewChannelTabPayload
} from '@components/vueTabs/newChannelModel';
import {createNewChannelController, validateNewChannelFields} from '@components/vueTabs/newChannelModel';

const props = defineProps<{
  tab: NewChannelTabBridge,
  payload: NewChannelTabPayload,
  managers?: NewChannelManagers,
  navigation?: NewChannelNavigation,
  handleChannelsTooMuch?: NewChannelLimitHandler,
  avatarEditor?: NewChannelAvatarEditor
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = createManagerAccess();
const managers = props.managers || managerAccess.get('appChatsManager');
const title = ref('');
const about = ref('');
const languageVersion = ref(0);
const avatarHost = ref<HTMLDivElement>();
const isSubmitting = ref(false);
let nextButton: HTMLButtonElement;
let uploadAvatar: AvatarEditPayload | undefined;
let avatarEditor: NewChannelAvatarEditor | undefined = props.avatarEditor;

function t(key: Parameters<typeof i18nAdapter.t>[0]) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const validation = computed(() => validateNewChannelFields(title.value, about.value));
const titleError = computed(() => !!title.value && !validation.value.titleValid);
const aboutError = computed(() => !!about.value && !validation.value.aboutValid);

function updateNextButton() {
  if(!nextButton) return;

  nextButton.classList.toggle('is-visible', validation.value.canSubmit);
  nextButton.classList.toggle('hide', !validation.value.canSubmit);
  nextButton.disabled = !validation.value.canSubmit || isSubmitting.value;
}

function getLimitHandler(): NewChannelLimitHandler {
  if(props.handleChannelsTooMuch) return props.handleChannelsTooMuch;

  return (getPromise) => import('@components/popups/channelsTooMuch')
  .then(({handleChannelsTooMuch}) => handleChannelsTooMuch(getPromise));
}

async function openChannel(channelId: ChatId) {
  if(props.navigation) {
    props.navigation.appImManager.setInnerPeer({peerId: channelId.toPeerId(true)});
    props.navigation.appSidebarLeft.removeTabFromHistory(props.tab as unknown as SliderSuperTab);
    void props.navigation.addChatUsers({
      peerId: channelId.toPeerId(true),
      slider: props.tab.slider,
      skippable: true
    });
    return;
  }

  const [{default: appImManager}, {default: appSidebarLeft}, {default: addChatUsers}] = await Promise.all([
    import('@lib/appImManager'),
    import('@components/sidebarLeft'),
    import('@components/addChatUsers')
  ]);
  appImManager.setInnerPeer({peerId: channelId.toPeerId(true)});
  appSidebarLeft.removeTabFromHistory(props.tab as unknown as SliderSuperTab);
  void addChatUsers({
    peerId: channelId.toPeerId(true),
    slider: props.tab.slider,
    skippable: true
  });
}

const controller = createNewChannelController({
  managers,
  handleChannelsTooMuch: getLimitHandler(),
  openAfter: props.payload.openAfter ?? true,
  onCreate: props.payload.onCreate,
  close: () => props.tab.close(),
  openChannel,
  onError: (error) => console.error('createChannel error', error)
});

async function submit() {
  if(isSubmitting.value) return;

  isSubmitting.value = true;
  try {
    await controller.submit({
      title: title.value,
      about: about.value,
      uploadAvatar: avatarEditor?.getUpload()
    });
  } finally {
    isSubmitting.value = false;
    updateNextButton();
  }
}

watch([validation, isSubmitting, languageVersion], updateNextButton, {immediate: true});

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

onMounted(() => {
  props.tab.container.classList.add('new-channel-container');
  if(avatarEditor) {
    avatarHost.value?.append(avatarEditor.container);
  } else {
    void import('@components/avatarEdit').then(({default: AvatarEdit}) => {
      if(lifecycle.disposed) return;

      const editor = new AvatarEdit((payload) => {
        uploadAvatar = payload;
      });
      avatarEditor = {
        container: editor.container,
        clear: () => editor.clear(),
        getUpload: () => uploadAvatar
      };
      avatarHost.value?.append(editor.container);
    });
  }

  nextButton = ButtonCorner({icon: 'arrow_next'});
  nextButton.dataset.testid = 'new-channel-next';
  nextButton.addEventListener('click', () => void submit());
  props.tab.content.append(nextButton);
  updateNextButton();
});

onBeforeUnmount(() => {
  controller.dispose();
  avatarEditor?.clear();
  avatarEditor?.container.remove();
  nextButton?.remove();
  props.tab.container.classList.remove('new-channel-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.new-channel-tab(data-testid="new-channel-tab" :aria-busy="isSubmitting")
  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          div.avatar-edit-host(ref="avatarHost" data-testid="new-channel-avatar")
          .input-wrapper
            .input-field
              input.input-field-input(
                id="new-channel-name"
                type="text"
                autocomplete="off"
                required
                maxlength="128"
                data-testid="new-channel-name"
                v-model="title"
                :class="{'is-empty': !title, error: titleError}"
                :aria-invalid="titleError"
              )
              .input-field-border
              label(for="new-channel-name") {{ t('EnterChannelName') }}
            .input-field
              textarea.input-field-input(
                id="new-channel-description"
                autocomplete="off"
                maxlength="255"
                rows="2"
                data-testid="new-channel-description"
                v-model="about"
                :class="{'is-empty': !about, error: aboutError}"
                :aria-invalid="aboutError"
              )
              .input-field-border
              label(for="new-channel-description") {{ t('DescriptionOptionalPlaceholder') }}
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('Channel.DescriptionHolderDescrpiton') }}
</template>
