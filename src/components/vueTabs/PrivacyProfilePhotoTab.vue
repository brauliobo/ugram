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
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import ProgressivePreloader from '@components/preloader';
import PrivacyTab from '@components/vueTabs/PrivacyTab.vue';
import { createAdapterLifecycle, createI18nAdapter, createManagerAccess, subscribeToRootScopeEvent } from '@/vue/adapters';
import rootScope from '@lib/rootScope';
const props = defineProps({
    tab: { type: Object, required: true },
    managers: { type: Object, required: false },
    privacyManagers: { type: Object, required: false },
    uploadFallback: { type: Function, required: false }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = createManagerAccess();
const profileManager = ((_a = props.managers) === null || _a === void 0 ? void 0 : _a.appProfileManager) || managerAccess.get('appProfileManager');
const fallback = ref();
const isLoading = ref(true);
const isUploading = ref(false);
const languageVersion = ref(0);
const avatarHost = ref();
let uploadProgress;
let uploadPreloader;
let avatarMiddleware;
let disposed = false;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function clearAvatar() {
    var _a;
    avatarMiddleware === null || avatarMiddleware === void 0 ? void 0 : avatarMiddleware.destroy();
    avatarMiddleware = undefined;
    (_a = avatarHost.value) === null || _a === void 0 ? void 0 : _a.replaceChildren();
}
function renderAvatar(photo) {
    return __awaiter(this, void 0, void 0, function* () {
        clearAvatar();
        if (!photo || !avatarHost.value || disposed)
            return;
        const [{ avatarNew, wrapPhotoToAvatar }, { getMiddleware }] = yield Promise.all([
            import('@components/avatarNew'),
            import('@helpers/middleware')
        ]);
        if (disposed || !avatarHost.value)
            return;
        const middleware = getMiddleware();
        const avatar = avatarNew({
            middleware: middleware.get(),
            size: 36,
            isDialog: false
        });
        avatarMiddleware = middleware;
        avatarHost.value.append(avatar.node);
        yield wrapPhotoToAvatar(avatar, Object.assign(Object.assign({}, photo), { video_sizes: undefined }), 36);
    });
}
function refreshFallback() {
    return __awaiter(this, void 0, void 0, function* () {
        if (disposed || uploadProgress)
            return;
        isLoading.value = true;
        try {
            const userFull = yield profileManager.getProfile(rootScope.myId.toUserId());
            if (disposed)
                return;
            fallback.value = userFull === null || userFull === void 0 ? void 0 : userFull.fallback_photo;
            void renderAvatar(fallback.value);
        }
        finally {
            if (!disposed)
                isLoading.value = false;
        }
    });
}
function finishUpload() {
    uploadProgress = undefined;
    isUploading.value = false;
    uploadPreloader === null || uploadPreloader === void 0 ? void 0 : uploadPreloader.detach();
    void refreshFallback();
}
function showUploadProgress(progress) {
    uploadProgress = progress;
    isUploading.value = true;
    uploadPreloader !== null && uploadPreloader !== void 0 ? uploadPreloader : (uploadPreloader = new ProgressivePreloader({ isUpload: true, cancelable: false }));
    void nextTick(() => {
        if (uploadProgress === progress && avatarHost.value)
            uploadPreloader === null || uploadPreloader === void 0 ? void 0 : uploadPreloader.attach(avatarHost.value, true, progress);
    });
    progress.catch(() => {
        if (uploadProgress === progress)
            finishUpload();
    });
}
function setFallback() {
    return __awaiter(this, void 0, void 0, function* () {
        const options = {
            onUploadStart: showUploadProgress,
            onUploaded: finishUpload
        };
        if (props.uploadFallback) {
            props.uploadFallback(options);
            return;
        }
        const { pickAvatarAndUpload } = yield import('@components/avatarEdit');
        if (disposed)
            return;
        pickAvatarAndUpload({
            managers: rootScope.managers,
            mode: 'fallback',
            onUploadStart: options.onUploadStart,
            onUploaded: options.onUploaded
        });
    });
}
function removeFallback() {
    return __awaiter(this, void 0, void 0, function* () {
        const { default: confirmationPopup } = yield import('@components/confirmationPopup');
        if (disposed)
            return;
        try {
            yield confirmationPopup({
                titleLangKey: 'PrivacySettingsController.RemovePublicPhotoConfirmTitle',
                descriptionLangKey: 'PrivacySettingsController.RemovePublicPhotoConfirmDescription',
                button: { langKey: 'Remove', isDanger: true }
            });
        }
        catch (_a) {
            return;
        }
        yield profileManager.clearFallbackProfilePhoto();
        void refreshFallback();
    });
}
function onFallbackRowClick() {
    var _a;
    if (uploadProgress) {
        (_a = uploadProgress.cancel) === null || _a === void 0 ? void 0 : _a.call(uploadProgress);
        return;
    }
    void removeFallback();
}
i18nAdapter.subscribe(() => languageVersion.value++, lifecycle);
subscribeToRootScopeEvent('user_full_update', (userId) => {
    if (userId === rootScope.myId.toUserId())
        void refreshFallback();
}, lifecycle);
onMounted(() => {
    props.tab.container.classList.add('privacy-tab', 'privacy-profile-photo');
    void refreshFallback();
});
onBeforeUnmount(() => {
    var _a;
    disposed = true;
    (_a = uploadProgress === null || uploadProgress === void 0 ? void 0 : uploadProgress.cancel) === null || _a === void 0 ? void 0 : _a.call(uploadProgress);
    uploadPreloader === null || uploadPreloader === void 0 ? void 0 : uploadPreloader.detach();
    clearAvatar();
    lifecycle.dispose();
    props.tab.container.classList.remove('privacy-tab', 'privacy-profile-photo');
});</script>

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
