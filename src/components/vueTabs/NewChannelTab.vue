<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import {getIconContent} from '@components/icon';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import CreationAvatarEditor from '@components/vueTabs/CreationAvatarEditor.vue';
import creationStyles from '@components/vueTabs/creationTabs.module.scss';
import {createNewChannelController, validateNewChannelFields} from '@components/vueTabs/newChannelModel';

const props = defineProps({
  tab: {type: Object, required: true},
  payload: {type: Object, required: true},
  managers: {type: Object, required: false},
  navigation: {type: Object, required: false},
  handleChannelsTooMuch: {type: Function, required: false},
  avatarEditor: {type: Object, required: false},
  reportError: {type: Function, required: false}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = createManagerAccess();
const managers = props.managers || managerAccess.get('appChatsManager');
const title = ref(props.payload.title || '');
const about = ref(props.payload.about || '');
const languageVersion = ref(0);
const titleInput = ref();
const aboutInput = ref();
const avatar = ref();
const snapshot = ref({submitting: false, error: undefined});
let unsubscribe;

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const validation = computed(() => validateNewChannelFields(title.value, about.value));
const titleError = computed(() => !!title.value && !validation.value.titleValid);
const aboutError = computed(() => !!about.value && !validation.value.aboutValid);

function getLimitHandler() {
  if(props.handleChannelsTooMuch)
    return props.handleChannelsTooMuch;
  return (getPromise) => import('@components/popups/channelsTooMuch')
    .then(({handleChannelsTooMuch}) => handleChannelsTooMuch(getPromise));
}

async function openChannel(channelId) {
  if(props.navigation) {
    await props.navigation.appImManager.setInnerPeer({peerId: channelId.toPeerId(true)});
    props.navigation.appSidebarLeft.removeTabFromHistory(props.tab);
    await props.navigation.addChatUsers({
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
  await appImManager.setInnerPeer({peerId: channelId.toPeerId(true)});
  appSidebarLeft.removeTabFromHistory(props.tab);
  await addChatUsers({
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
  onError: (error) => (props.reportError || console.error)('create channel error', error)
});

async function submit() {
  if(!validation.value.canSubmit || snapshot.value.submitting)
    return;
  await controller.submit({
    title: title.value,
    about: about.value,
    uploadAvatar: avatar.value?.getUpload()
  });
}

function continueFromTitle() {
  if(!validation.value.titleValid)
    return;
  aboutInput.value?.focus();
}

i18nAdapter.subscribe(() => languageVersion.value++, lifecycle);
onMounted(() => {
  props.tab.container.classList.add('new-channel-container');
  unsubscribe = controller.subscribe((next) => snapshot.value = next);
  void nextTick(() => titleInput.value?.focus());
});
onBeforeUnmount(() => {
  unsubscribe?.();
  controller.dispose();
  props.tab.container.classList.remove('new-channel-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.new-channel-tab(:class="creationStyles.root" data-testid="new-channel-tab" :aria-busy="snapshot.submitting")
  section.sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content(:class="creationStyles.content")
        CreationAvatarEditor(
          ref="avatar"
          data-testid="new-channel-avatar"
          :editor="avatarEditor"
          :label="t('ChatAutomation.EditPhoto')"
        )
        .input-wrapper
          .input-field
            input#new-channel-name.input-field-input(
              ref="titleInput"
              type="text"
              autocomplete="off"
              required
              maxlength="128"
              data-testid="new-channel-name"
              v-model="title"
              :class="{'is-empty': !title, error: titleError}"
              :aria-invalid="titleError"
              @input="controller.clearError()"
              @keydown.enter.prevent="continueFromTitle"
            )
            .input-field-border
            label(for="new-channel-name") {{ t('EnterChannelName') }}
          .input-field
            textarea#new-channel-description.input-field-input(
              ref="aboutInput"
              autocomplete="off"
              maxlength="255"
              rows="3"
              data-testid="new-channel-description"
              v-model="about"
              :class="{'is-empty': !about, error: aboutError}"
              :aria-invalid="aboutError"
              @input="controller.clearError()"
              @keydown.ctrl.enter.prevent="submit"
              @keydown.meta.enter.prevent="submit"
            )
            .input-field-border
            label(for="new-channel-description") {{ t('DescriptionOptionalPlaceholder') }}
      .sidebar-left-section-caption.sidebar-left-section-content {{ t('Channel.DescriptionHolderDescrpiton') }}
  p(v-if="snapshot.error" :class="creationStyles.error" role="alert" data-testid="new-channel-error") {{ t('Error.AnError') }}
  Teleport(:to="props.tab.content")
    button.btn-circle.btn-corner.z-depth-1.is-visible(
      :class="creationStyles.next"
      v-if="validation.canSubmit"
      type="button"
      data-testid="new-channel-next"
      :disabled="snapshot.submitting"
      :aria-label="t('PasscodeLock.Next')"
      @click="submit"
    )
      span.button-icon(aria-hidden="true") {{ getIconContent('arrow_next') }}
</template>
