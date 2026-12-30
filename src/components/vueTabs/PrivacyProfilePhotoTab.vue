<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import ProgressivePreloader from '@components/preloader';
import Icon from '@/vue/common/display/Icon.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import PrivacyTab from '@components/vueTabs/PrivacyTab.vue';
import {toastNew} from '@components/toast';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import {createPrivacyProfilePhotoController} from '@components/vueTabs/privacyProfilePhotoController';
import rootScope from '@lib/rootScope';

const props = defineProps({
  confirmation: {type: Function, required: false},
  controllerFactory: {type: Function, required: false},
  eventSource: {type: Object, required: false},
  managers: {type: Object, required: false},
  myUserId: {type: Number, required: false},
  onError: {type: Function, required: false},
  privacyManagers: {type: Object, required: false},
  tab: {type: Object, required: true},
  uploadFallback: {type: Function, required: false}
});

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = createManagerAccess();
const profileManager = props.managers?.appProfileManager || managerAccess.get('appProfileManager');
const languageVersion = ref(0);
const avatarHost = ref();
const handleError = props.onError || (() => toastNew({langPackKey: 'Error.AnError'}));
const controller = (props.controllerFactory || createPrivacyProfilePhotoController)({
  eventSource: props.eventSource,
  myUserId: props.myUserId ?? rootScope.myId.toUserId(),
  onError: handleError,
  profileManager
});
const snapshot = ref(controller.getSnapshot());
const unsubscribe = controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
const isRTL = computed(() => {
  languageVersion.value;
  return i18nAdapter.getSnapshot().isRTL;
});
let avatarGeneration = 0;
let avatarMiddleware;
let pendingAvatarMiddleware;
let uploadPreloader;

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function disposePendingAvatar() {
  pendingAvatarMiddleware?.destroy();
  pendingAvatarMiddleware = undefined;
}

function disposeActiveAvatar() {
  avatarMiddleware?.destroy();
  avatarMiddleware = undefined;
}

function clearAvatar() {
  avatarGeneration++;
  disposePendingAvatar();
  disposeActiveAvatar();
  avatarHost.value?.replaceChildren();
}

async function renderAvatar(photo) {
  const generation = ++avatarGeneration;
  disposePendingAvatar();
  if(!photo || lifecycle.disposed) {
    if(!photo) {
      disposeActiveAvatar();
      avatarHost.value?.replaceChildren();
    }
    return;
  }
  if(!avatarHost.value)
    return;

  let middleware;
  try {
    const [{avatarNew, wrapPhotoToAvatar}, {getMiddleware}] = await Promise.all([
      import('@components/avatarNew'),
      import('@helpers/middleware')
    ]);
    if(lifecycle.disposed || generation !== avatarGeneration || !avatarHost.value)
      return;
    middleware = getMiddleware();
    pendingAvatarMiddleware = middleware;
    const avatar = avatarNew({middleware: middleware.get(), size: 36, isDialog: false});
    await wrapPhotoToAvatar(avatar, {...photo, video_sizes: undefined}, 36);
    if(lifecycle.disposed || generation !== avatarGeneration || !avatarHost.value) {
      if(pendingAvatarMiddleware === middleware)
        pendingAvatarMiddleware = undefined;
      middleware.destroy();
      return;
    }
    pendingAvatarMiddleware = undefined;
    const previousMiddleware = avatarMiddleware;
    avatarMiddleware = middleware;
    const host = avatarHost.value;
    const preloaderNode = uploadPreloader?.preloader;
    if(preloaderNode && preloaderNode.parentElement === host) {
      host.replaceChildren(avatar.node, preloaderNode);
    } else {
      host.replaceChildren(avatar.node);
    }
    previousMiddleware?.destroy();
  } catch(error) {
    if(pendingAvatarMiddleware === middleware)
      pendingAvatarMiddleware = undefined;
    middleware?.destroy();
    if(!lifecycle.disposed && generation === avatarGeneration)
      handleError(error);
  }
}

async function syncUploadProgress(progress) {
  uploadPreloader?.detach();
  if(!progress || !avatarHost.value || lifecycle.disposed)
    return;
  uploadPreloader ||= new ProgressivePreloader({isUpload: true, cancelable: false});
  await nextTick();
  if(!lifecycle.disposed && snapshot.value.uploadProgress === progress && avatarHost.value)
    uploadPreloader.attach(avatarHost.value, true, progress);
}

async function setFallback() {
  try {
    const uploadOptions = {
      onUploaded: () => controller.uploadCompleted(),
      onUploadStart: (progress) => controller.beginUpload(progress)
    };
    if(props.uploadFallback) {
      props.uploadFallback(uploadOptions);
      return;
    }
    const {pickAvatarAndUpload} = await import('@components/avatarEdit');
    if(lifecycle.disposed)
      return;
    pickAvatarAndUpload({
      managers: rootScope.managers,
      mode: 'fallback',
      ...uploadOptions
    });
  } catch(error) {
    if(!lifecycle.disposed)
      handleError(error);
  }
}

async function removeFallback() {
  if(snapshot.value.isUploading) {
    controller.cancelUpload();
    return;
  }
  let confirm = props.confirmation;
  if(!confirm) {
    try {
      confirm = (await import('@components/confirmationPopup')).default;
    } catch(error) {
      if(!lifecycle.disposed)
        handleError(error);
      return;
    }
  }
  if(lifecycle.disposed)
    return;
  try {
    await confirm({
      titleLangKey: 'PrivacySettingsController.RemovePublicPhotoConfirmTitle',
      descriptionLangKey: 'PrivacySettingsController.RemovePublicPhotoConfirmDescription',
      button: {langKey: 'Remove', isDanger: true}
    });
  } catch(_) {
    return;
  }
  await controller.removeFallback();
}

i18nAdapter.subscribe(() => languageVersion.value++, lifecycle);
watch(
  [() => snapshot.value.fallback?.id ?? snapshot.value.fallback, avatarHost],
  () => void renderAvatar(snapshot.value.fallback),
  {flush: 'post', immediate: true}
);
watch(() => snapshot.value.uploadProgress, (progress) => void syncUploadProgress(progress), {flush: 'post'});

onMounted(() => {
  props.tab.container.classList.add('privacy-tab', 'privacy-profile-photo');
  void controller.refresh();
});
onBeforeUnmount(() => {
  unsubscribe();
  controller.dispose();
  uploadPreloader?.detach();
  clearAvatar();
  lifecycle.dispose();
  props.tab.container.classList.remove('privacy-tab', 'privacy-profile-photo');
});
</script>

<template lang="pug">
div.privacy-profile-photo-tab(
  data-testid="privacy-profile-photo-tab"
  :aria-busy="snapshot.isLoading"
  :data-error="snapshot.error ? 'true' : 'false'"
  :dir="isRTL ? 'rtl' : 'ltr'"
)
  PrivacyTab(:tab="props.tab" tab-id="profilePhoto" :managers="props.privacyManagers")
  .sidebar-left-section-container.privacy-public-photo(data-testid="privacy-public-photo")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('PrivacySettingsController.PublicPhoto') }}
          StateBlock(
            v-if="snapshot.error"
            kind="error"
            :message="t('Error.AnError')"
            :action-label="t('Retry')"
            action-test-id="privacy-public-photo-retry"
            test-id="privacy-public-photo-error"
            compact
            @action="controller.refresh"
          )
          button.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
            type="button"
            data-testid="privacy-public-photo-set"
            :disabled="snapshot.isLoading || snapshot.isRemoving || snapshot.isUploading"
            @click="setFallback"
          )
            Icon.row-icon(name="cameraadd" size="lg")
            .row-title-row.row-row
              .row-title {{ t(snapshot.fallback ? 'PrivacySettingsController.UpdatePublicPhoto' : 'PrivacySettingsController.SetPublicPhoto') }}
          button.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect.danger.privacy-public-photo-remove(
            v-if="snapshot.fallback || snapshot.isUploading"
            type="button"
            data-testid="privacy-public-photo-remove"
            :aria-label="t(snapshot.isUploading ? 'Cancel' : 'PrivacySettingsController.RemovePublicPhoto')"
            :class="{'is-uploading': snapshot.isUploading}"
            :disabled="snapshot.isRemoving"
            @click="removeFallback"
          )
            .row-icon.row-media.row-media-small.privacy-public-photo-media(ref="avatarHost" aria-hidden="true")
            .row-title-row.row-row
              .row-title {{ t(snapshot.isUploading ? 'Cancel' : 'PrivacySettingsController.RemovePublicPhoto') }}
      .sidebar-left-section-caption.sidebar-left-section-content {{ t('PrivacySettingsController.PublicPhoto.Help') }}
</template>

<style scoped>
.privacy-public-photo button.row {
  width: 100%;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: start;
}

.privacy-public-photo button.row:disabled {
  cursor: default;
  opacity: var(--ds-opacity-half);
}

.privacy-public-photo-media {
  display: grid;
  overflow: hidden;
  place-items: center;
}
</style>
