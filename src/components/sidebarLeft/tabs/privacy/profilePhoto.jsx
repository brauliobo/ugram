var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import privacyTab from './privacyTab';
import PrivacySection from '@components/privacySection';
import { i18n } from '@lib/langPack';
import SettingSection from '@components/settingSection';
import Row from '@components/row';
import { pickAvatarAndUpload } from '@components/avatarEdit';
import confirmationPopup from '@components/confirmationPopup';
import rootScope from '@lib/rootScope';
import { avatarNew, wrapPhotoToAvatar } from '@components/avatarNew';
import { getMiddleware } from '@helpers/middleware';
import ProgressivePreloader from '@components/preloader';
const caption = 'PrivacySettingsController.ProfilePhoto.CustomHelp';
// Public (fallback) profile photo: a standalone photo shown to peers restricted
// from seeing the real one. Set / Update / Remove, with the remove control
// doubling as an upload-progress + cancel slot. Lives below the privacy section.
function buildFallbackSection(tab) {
    let avatarMiddleware;
    let uploadPreloader;
    let uploadProgress;
    const renderRemoveAvatar = (fallback) => {
        avatarMiddleware === null || avatarMiddleware === void 0 ? void 0 : avatarMiddleware.destroy();
        removeMedia.replaceChildren();
        if (!fallback)
            return;
        avatarMiddleware = getMiddleware();
        const avatar = avatarNew({
            middleware: avatarMiddleware.get(),
            size: 36,
            isDialog: false
        });
        removeMedia.appendChild(avatar.node);
        // The fallback (public) photo is a standalone Photo, NOT one of the peer's
        // listed profile photos, so it must be downloaded via inputPhotoFileLocation
        // (its own access_hash + file_reference) — which is what wrapPhoto does.
        // Rendering it through a synthetic userProfilePhoto builds an
        // inputPeerPhotoFileLocation the server can't resolve for a fallback photo
        // → FILE_ID_INVALID. Show the static cover (strip video_sizes); a 36px
        // control doesn't need the ~2MB animated variant.
        wrapPhotoToAvatar(avatar, Object.assign(Object.assign({}, fallback), { video_sizes: undefined }), 36);
    };
    const refreshFallback = () => __awaiter(this, void 0, void 0, function* () {
        // An in-flight upload owns the row (progress + cancel) — don't disturb it.
        if (uploadProgress)
            return;
        const userFull = yield tab.managers.appProfileManager.getProfile(rootScope.myId.toUserId());
        const fallback = userFull === null || userFull === void 0 ? void 0 : userFull.fallback_photo;
        const hasFallback = !!fallback;
        removeRow.container.classList.toggle('hide', !hasFallback);
        fallbackRow.title.replaceChildren(i18n(hasFallback ?
            'PrivacySettingsController.UpdatePublicPhoto' :
            'PrivacySettingsController.SetPublicPhoto'));
        renderRemoveAvatar(hasFallback ? fallback : undefined);
    });
    const endUploadProgress = () => {
        uploadProgress = undefined;
        removeRow.container.classList.remove('is-uploading');
        uploadPreloader === null || uploadPreloader === void 0 ? void 0 : uploadPreloader.detach();
        refreshFallback();
    };
    const showUploadProgress = (progress) => {
        uploadProgress = progress;
        // Switch the row into "uploading" mode: a progress ring over the avatar slot
        // (overlays the previous photo if any), and a click cancels (onRemoveRowClick).
        removeRow.container.classList.remove('hide');
        removeRow.container.classList.add('is-uploading');
        uploadPreloader !== null && uploadPreloader !== void 0 ? uploadPreloader : (uploadPreloader = new ProgressivePreloader({ isUpload: true, cancelable: false }));
        uploadPreloader.attach(removeMedia, true, progress);
        // Cancel / failure reverts the row; success is handled via onUploaded.
        progress.catch(() => {
            if (uploadProgress === progress)
                endUploadProgress();
        });
    };
    const onSetFallbackClick = () => {
        pickAvatarAndUpload({
            managers: tab.managers,
            mode: 'fallback',
            onUploadStart: (progress) => showUploadProgress(progress),
            onUploaded: () => endUploadProgress()
        });
    };
    const onRemoveFallbackClick = () => __awaiter(this, void 0, void 0, function* () {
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
        yield tab.managers.appProfileManager.clearFallbackProfilePhoto();
        refreshFallback();
    });
    const onRemoveRowClick = () => {
        if (uploadProgress) {
            uploadProgress.cancel();
            return;
        }
        onRemoveFallbackClick();
    };
    const section = new SettingSection({
        name: 'PrivacySettingsController.PublicPhoto',
        caption: 'PrivacySettingsController.PublicPhoto.Help'
    });
    const fallbackRow = new Row({
        icon: 'cameraadd',
        titleLangKey: 'PrivacySettingsController.SetPublicPhoto',
        clickable: () => onSetFallbackClick(),
        listenerSetter: tab.listenerSetter
    });
    // The remove control is a transparent-danger Row whose media is the
    // currently-set public photo (instead of a delete icon). While an upload is
    // running it shows a progress ring in that slot, and a click cancels it.
    const removeRow = new Row({
        titleLangKey: 'PrivacySettingsController.RemovePublicPhoto',
        clickable: () => onRemoveRowClick(),
        listenerSetter: tab.listenerSetter
    });
    removeRow.container.classList.add('danger', 'privacy-public-photo-remove');
    const removeMedia = removeRow.createMedia('medium');
    section.content.append(fallbackRow.container, removeRow.container);
    tab.scrollable.append(section.container);
    refreshFallback();
    tab.listenerSetter.add(rootScope)('user_full_update', (userId) => {
        if (userId === rootScope.myId.toUserId())
            refreshFallback();
    });
}
export default privacyTab('privacy-profile-photo', (tab) => {
    new PrivacySection({
        tab,
        title: 'PrivacyProfilePhotoTitle',
        inputKey: 'inputPrivacyKeyProfilePhoto',
        captions: [caption, caption, caption],
        exceptionTexts: ['PrivacySettingsController.NeverShare', 'PrivacySettingsController.AlwaysShare'],
        appendTo: tab.scrollable,
        managers: tab.managers
    });
    buildFallbackSection(tab);
});
