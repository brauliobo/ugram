<script setup lang="ts">
import {nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import type {Photo, UserFull} from '@layer';
import type {CancellablePromise} from '@helpers/cancellablePromise';
import type {InputFile} from '@layer';
import ProgressivePreloader from '@components/preloader';
import PrivacyTab from '@components/vueTabs/PrivacyTab.vue';
import type {PrivacyTabBridge} from '@components/vueTabs/privacyTabsModel';
import type {PrivacySectionManager} from '@components/privacySectionModel';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess, subscribeToRootScopeEvent} from '@/vue/adapters';
import type {UiManagers} from '@/vue/adapters/managers';
import rootScope from '@lib/rootScope';

type ProfilePhotoManagers = {
  appProfileManager: Pick<UiManagers['appProfileManager'], 'getProfile' | 'clearFallbackProfilePhoto'>
};

type UploadFallback = (options: {
  onUploadStart: (progress: CancellablePromise<InputFile>) => void,
  onUploaded: () => void
}) => void;

const props = defineProps<{
  tab: PrivacyTabBridge,
  managers?: ProfilePhotoManagers,
  privacyManagers?: PrivacySectionManager,
  uploadFallback?: UploadFallback
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = createManagerAccess();
const profileManager = props.managers?.appProfileManager || managerAccess.get('appProfileManager');
const fallback = ref<Photo.photo>();
const isLoading = ref(true);
const isUploading = ref(false);
const languageVersion = ref(0);
const avatarHost = ref<HTMLDivElement>();
let uploadProgress: CancellablePromise<InputFile> | undefined;
let uploadPreloader: ProgressivePreloader | undefined;
let avatarMiddleware: {get: () => unknown, destroy: () => void} | undefined;
let disposed = false;

function t(key: any) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function clearAvatar() {
  avatarMiddleware?.destroy();
  avatarMiddleware = undefined;
  avatarHost.value?.replaceChildren();
}

async function renderAvatar(photo: Photo.photo | undefined) {
  clearAvatar();
  if(!photo || !avatarHost.value || disposed) return;

  const [{avatarNew, wrapPhotoToAvatar}, {getMiddleware}] = await Promise.all([
    import('@components/avatarNew'),
    import('@helpers/middleware')
  ]);
  if(disposed || !avatarHost.value) return;

  const middleware = getMiddleware();
  const avatar = avatarNew({
    middleware: middleware.get(),
    size: 36,
    isDialog: false
  });
  avatarMiddleware = middleware;
  avatarHost.value.append(avatar.node);
  await wrapPhotoToAvatar(avatar, {...photo, video_sizes: undefined}, 36);
}

async function refreshFallback() {
  if(disposed || uploadProgress) return;

  isLoading.value = true;
  try {
    const userFull = await profileManager.getProfile(rootScope.myId.toUserId());
    if(disposed) return;
    fallback.value = (userFull as UserFull.userFull)?.fallback_photo as Photo.photo | undefined;
    void renderAvatar(fallback.value);
  } finally {
    if(!disposed) isLoading.value = false;
  }
}

function finishUpload() {
  uploadProgress = undefined;
  isUploading.value = false;
  uploadPreloader?.detach();
  void refreshFallback();
}

function showUploadProgress(progress: CancellablePromise<InputFile>) {
  uploadProgress = progress;
  isUploading.value = true;
  uploadPreloader ??= new ProgressivePreloader({isUpload: true, cancelable: false});
  void nextTick(() => {
    if(uploadProgress === progress && avatarHost.value) uploadPreloader?.attach(avatarHost.value, true, progress);
  });
  progress.catch(() => {
    if(uploadProgress === progress) finishUpload();
  });
}

async function setFallback() {
  const options: Parameters<UploadFallback>[0] = {
    onUploadStart: showUploadProgress,
    onUploaded: finishUpload
  };
  if(props.uploadFallback) {
    props.uploadFallback(options);
    return;
  }

  const {pickAvatarAndUpload} = await import('@components/avatarEdit');
  if(disposed) return;

  pickAvatarAndUpload({
    managers: rootScope.managers,
    mode: 'fallback',
    onUploadStart: options.onUploadStart,
    onUploaded: options.onUploaded
  });
}

async function removeFallback() {
  const {default: confirmationPopup} = await import('@components/confirmationPopup');
  if(disposed) return;

  try {
    await confirmationPopup({
      titleLangKey: 'PrivacySettingsController.RemovePublicPhotoConfirmTitle',
      descriptionLangKey: 'PrivacySettingsController.RemovePublicPhotoConfirmDescription',
      button: {langKey: 'Remove', isDanger: true}
    });
  } catch{
    return;
  }

  await profileManager.clearFallbackProfilePhoto();
  void refreshFallback();
}

function onFallbackRowClick() {
  if(uploadProgress) {
    uploadProgress.cancel?.();
    return;
  }

  void removeFallback();
}

i18nAdapter.subscribe(() => languageVersion.value++, lifecycle);
subscribeToRootScopeEvent('user_full_update', (userId) => {
  if(userId === rootScope.myId.toUserId()) void refreshFallback();
}, lifecycle);

onMounted(() => {
  props.tab.container.classList.add('privacy-tab', 'privacy-profile-photo');
  void refreshFallback();
});

onBeforeUnmount(() => {
  disposed = true;
  uploadProgress?.cancel?.();
  uploadPreloader?.detach();
  clearAvatar();
  lifecycle.dispose();
  props.tab.container.classList.remove('privacy-tab', 'privacy-profile-photo');
});
</script>

<template lang="pug">
div.privacy-profile-photo-tab(data-testid="privacy-profile-photo-tab")
  PrivacyTab(:tab="props.tab" tab-id="profilePhoto" :managers="props.privacyManagers")
  .sidebar-left-section-container.privacy-public-photo(data-testid="privacy-public-photo")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('PrivacySettingsController.PublicPhoto') }}
          .row.row-with-icon.row-clickable.hover-effect(
            data-testid="privacy-public-photo-set"
            @click="setFallback"
          )
            .row-icon.tgico.cameraadd
            .row-title-row.row-row
              .row-title {{ t(fallback ? 'PrivacySettingsController.UpdatePublicPhoto' : 'PrivacySettingsController.SetPublicPhoto') }}
          .row.row-with-icon.row-clickable.hover-effect.danger(
            v-if="fallback || isUploading"
            data-testid="privacy-public-photo-remove"
            :class="{'is-uploading': isUploading}"
            @click="onFallbackRowClick"
          )
            .row-icon.privacy-public-photo-media(ref="avatarHost")
            .row-title-row.row-row
              .row-title {{ t('PrivacySettingsController.RemovePublicPhoto') }}
      .sidebar-left-section-caption.sidebar-left-section-content {{ t('PrivacySettingsController.PublicPhoto.Help') }}
</template>
