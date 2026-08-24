var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import Icon from '@components/icon';
import { getOverlayRoot } from '@helpers/appWindow';
import { animateImageToTarget } from '@helpers/animateImageToTarget';
import { createImageAndURLFromBlob } from '@helpers/createImageAndURLFromBlob';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import { getFileAndOpenEditor } from '@helpers/getFileAndOpenEditor';
import { revokeObjectURL } from '@helpers/objectUrl';
import appDownloadManager from '@lib/appDownloadManager';
import choosePhotoSize from '@appManagers/utils/photos/choosePhotoSize';
import chooseProfileVideoSize from '@appManagers/utils/photos/chooseProfileVideoSize';
import rootScope from '@lib/rootScope';
import { render } from 'solid-js/web';
import RenderProgressCircle from './mediaEditor/renderProgressCircle';
import { snapToViewport } from './mediaEditor/utils';
// video_start_ts (the cover frame) in seconds relative to the *trimmed* clip
// start, clamped within the clip. videoThumbnailPosition / videoCrop* are 0..1
// normalised over the *entire* source, so convert against the source duration.
function computeVideoStartTs(editorResult) {
    const editing = editorResult.editingMediaState;
    const sourceDuration = editorResult.videoDuration || 0;
    const trimStartSec = editing.videoCropStart * sourceDuration;
    const coverSec = editing.videoThumbnailPosition * sourceDuration;
    const clipLengthSec = editing.videoCropLength * sourceDuration;
    return Math.min(Math.max(0, coverSec - trimStartSec), clipLengthSec);
}
// Converts a finished media-editor result into upload thunks (cover JPEG +
// optional MP4 + video_start_ts), without touching any preview canvas. Shared
// by the contact-photo / fallback-photo flows that upload directly.
export function mediaEditorResultToAvatarPayload(editorResult_1) {
    return __awaiter(this, arguments, void 0, function* (editorResult, namePrefix = 'avatar') {
        const resultPayload = yield editorResult.getResult();
        if (editorResult.isVideo) {
            if (!resultPayload.thumb)
                return undefined;
            const videoStartTs = computeVideoStartTs(editorResult);
            return {
                file: () => appDownloadManager.upload(resultPayload.thumb.blob, namePrefix + '-cover.jpg'),
                video: () => appDownloadManager.upload(resultPayload.blob, namePrefix + '.mp4'),
                videoStartTs
            };
        }
        return {
            file: () => appDownloadManager.upload(resultPayload.blob, namePrefix + '.jpg')
        };
    });
}
// Shared tail of every "edited avatar → upload" flow: turn the editor result
// into upload thunks, surface cancellable progress, then upload as the right
// kind of photo (own / fallback / contact / suggested).
function handleAvatarEditorResult(opts) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b, _c, _d, _e, _f;
        const { result, managers, mode } = opts;
        // Drop the full-screen preview right away; the encode + upload run in the
        // background and the target avatar (if any) shows the upload progress.
        (_a = result.animatedPreview) === null || _a === void 0 ? void 0 : _a.remove();
        const namePrefix = mode === 'self' ? 'avatar' :
            mode === 'fallback' ? 'fallback' :
                (mode.suggest ? 'suggest' : 'personal');
        const payload = yield mediaEditorResultToAvatarPayload(result, namePrefix);
        if (!payload)
            return;
        const filePromise = payload.file();
        const videoPromise = (_b = payload.video) === null || _b === void 0 ? void 0 : _b.call(payload);
        // The bigger upload (video, if any) drives the visible progress; cancel
        // aborts BOTH. Capture original cancels before overriding (progressSource
        // is one of these promises, so reading its cancel after would recurse).
        const progressSource = videoPromise || filePromise;
        const fileCancel = (_c = filePromise.cancel) === null || _c === void 0 ? void 0 : _c.bind(filePromise);
        const videoCancel = (_d = videoPromise === null || videoPromise === void 0 ? void 0 : videoPromise.cancel) === null || _d === void 0 ? void 0 : _d.bind(videoPromise);
        progressSource.cancel = () => {
            fileCancel === null || fileCancel === void 0 ? void 0 : fileCancel();
            videoCancel === null || videoCancel === void 0 ? void 0 : videoCancel();
        };
        (_e = opts.onUploadStart) === null || _e === void 0 ? void 0 : _e.call(opts, progressSource);
        let file, video;
        try {
            [file, video] = yield Promise.all([filePromise, videoPromise]);
        }
        catch (_g) {
            return; // cancelled or upload failed
        }
        if (mode === 'self') {
            yield managers.appProfileManager.uploadProfilePhoto({
                file, video, videoStartTs: payload.videoStartTs
            });
        }
        else if (mode === 'fallback') {
            yield managers.appProfileManager.uploadProfilePhoto({
                file, video, videoStartTs: payload.videoStartTs, fallback: true
            });
        }
        else {
            yield managers.appProfileManager.uploadContactProfilePhoto({
                userId: mode.userId,
                file, video, videoStartTs: payload.videoStartTs,
                // "Set photo for X" (personal photo, only the current user sees it) needs
                // save:true for the server to actually apply + persist it. Suggesting only
                // sends the suggestion message (save stays false). Mirrors the official
                // clients (Android: set → suggest=F/save=T; suggest → suggest=T/save=F).
                suggest: mode.suggest || undefined,
                save: mode.suggest ? undefined : true
            });
        }
        (_f = opts.onUploaded) === null || _f === void 0 ? void 0 : _f.call(opts);
    });
}
// High-level helper: open the file picker + editor, then upload the result as a
// contact photo (personal or suggested) or as the user's own fallback photo.
export function pickAvatarAndUpload(opts) {
    getFileAndOpenEditor({
        isEditingForAvatar: true,
        isEditingForumAvatar: opts.isForum,
        acceptMediaTypes: ['photo', 'video'],
        onFinish: ({ editorResult }) => handleAvatarEditorResult({
            result: editorResult,
            managers: opts.managers,
            mode: opts.mode,
            onUploadStart: opts.onUploadStart,
            onUploaded: opts.onUploaded
        })
    });
}
// High-level helper: download an existing photo, open the avatar editor on it,
// and on confirm set the (edited) result as the user's OWN profile photo. Used
// to accept a suggested profile photo on the receiving side.
export function editAndSetOwnAvatar(opts) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        // Animated (video) suggested photo → download the full video variant and open
        // the editor in video mode, so accepting keeps the animation. Static → image.
        const videoSize = ((_a = opts.photo.video_sizes) === null || _a === void 0 ? void 0 : _a.length) ? chooseProfileVideoSize(opts.photo, 'full') : undefined;
        let file;
        if (videoSize) {
            const blob = yield appDownloadManager.downloadMedia({ media: opts.photo, thumb: videoSize });
            file = new File([blob], 'suggested.mp4', { type: 'video/mp4' });
        }
        else {
            const size = choosePhotoSize(opts.photo, 1280, 1280, true);
            const blob = yield appDownloadManager.downloadMedia({ media: opts.photo, thumb: size });
            file = new File([blob], 'suggested.jpg', { type: blob.type || 'image/jpeg' });
        }
        return openAvatarEditorWithFile(file, {
            isForum: opts.isForum,
            onFinish: (editorResult) => handleAvatarEditorResult({
                result: editorResult,
                managers: opts.managers,
                mode: 'self',
                onUploadStart: opts.onUploadStart,
                onUploaded: opts.onUploaded
            })
        });
    });
}
// Opens the avatar media editor on an already-obtained file/blob (no picker).
// Used when editing an existing photo (e.g. accepting a suggested profile photo).
export function openAvatarEditorWithFile(file_1, _a) {
    return __awaiter(this, arguments, void 0, function* (file, { isForum, onFinish, dontCreatePreview }) {
        const isVideo = file.type.startsWith('video/');
        let mediaSrc;
        if (isVideo) {
            mediaSrc = URL.createObjectURL(file);
        }
        else {
            const imgResult = yield createImageAndURLFromBlob(file);
            if (!imgResult.ok)
                return;
            mediaSrc = imgResult.url;
        }
        const { openMediaEditorFromMediaRaw } = yield import('@components/mediaEditor');
        openMediaEditorFromMediaRaw({
            isEditingForAvatar: true,
            isEditingForumAvatar: isForum,
            isVideoAvatarMode: isVideo,
            canFinishWithoutChanges: true,
            canImageResultInGIF: false,
            getMediaBlob: () => __awaiter(this, void 0, void 0, function* () { return file; }),
            managers: rootScope.managers,
            mediaSrc,
            mediaType: isVideo ? 'video' : 'image',
            initialTab: isVideo ? 'adjustments' : 'crop',
            onEditFinish: onFinish,
            dontCreatePreview,
            onClose: () => revokeObjectURL(mediaSrc)
        });
    });
}
export default class AvatarEdit {
    constructor(onChange, options) {
        this.container = document.createElement('div');
        this.container.classList.add('avatar-edit');
        this.canvas = document.createElement('canvas');
        this.canvas.classList.add('avatar-edit-canvas');
        this.icon = Icon('cameraadd', 'avatar-edit-icon');
        this.container.append(this.canvas, this.icon);
        attachClickEvent(this.container, () => {
            getFileAndOpenEditor({
                isEditingForAvatar: true,
                isEditingForumAvatar: options === null || options === void 0 ? void 0 : options.isForum,
                acceptMediaTypes: ['photo', 'video'],
                onFinish: ({ editorResult }) => {
                    finishFromResult({
                        result: editorResult,
                        onChange,
                        canvas: this.canvas
                    });
                }
            });
        });
    }
    clear() {
        const ctx = this.canvas.getContext('2d');
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
}
function finishFromResult(_a) {
    return __awaiter(this, arguments, void 0, function* ({ result: editorResult, canvas, onChange }) {
        // Video: don't block on the (real-time) encode here — fly the preview into the
        // avatar and show the progress ring on the avatar itself, encoding in the bg.
        if (editorResult.isVideo) {
            yield finishFromVideoResult({ editorResult, canvas, onChange });
            return;
        }
        const earlyDispose = () => {
            var _a;
            (_a = editorResult.animatedPreview) === null || _a === void 0 ? void 0 : _a.remove();
        };
        const resultPayload = yield editorResult.getResult();
        if (!editorResult.animatedPreview)
            return void earlyDispose();
        const imgResult = yield createImageAndURLFromBlob(resultPayload.blob);
        if (!imgResult.ok)
            return earlyDispose();
        const img = imgResult.img;
        const animatedImg = editorResult.animatedPreview;
        yield animateImageToTarget({ animatedImg, target: canvas, targetIsRound: true }).promise;
        const [width, height] = snapToViewport(1, editorResult.width, editorResult.height);
        [canvas.width, canvas.height] = [width, height];
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        revokeObjectURL(imgResult.url);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.fillRect(0, 0, width, height);
        // Doing this now prevents the avatar blinking to the old one
        onChange({
            file: () => appDownloadManager.upload(resultPayload.blob)
        });
        yield animatedImg.animate({
            opacity: [1, 0]
        }, {
            duration: 200,
            fill: 'forwards'
        }).finished;
        animatedImg.remove();
    });
}
function finishFromVideoResult(_a) {
    return __awaiter(this, arguments, void 0, function* ({ editorResult, canvas, onChange }) {
        // Fly the full-screen preview into the avatar circle straight away — we have
        // the preview frame immediately, so there's no need to wait for the encode.
        // The editor has already started closing.
        const animatedImg = editorResult.animatedPreview;
        let ringCleanup;
        if (animatedImg) {
            yield animateImageToTarget({ animatedImg, target: canvas, targetIsRound: true }).promise;
            // Spin an encode-progress ring centered on the avatar while the video
            // renders in the background, so nothing ever looks frozen.
            ringCleanup = spawnAvatarProgressRing(animatedImg, editorResult.creationProgress);
        }
        // Now wait for the real-time video encode to finish (it was kicked off inside
        // createFinalResult and keeps running after the editor closed).
        let resultPayload;
        try {
            resultPayload = yield editorResult.getResult();
        }
        catch (_b) { }
        if (!(resultPayload === null || resultPayload === void 0 ? void 0 : resultPayload.thumb)) {
            ringCleanup === null || ringCleanup === void 0 ? void 0 : ringCleanup();
            animatedImg === null || animatedImg === void 0 ? void 0 : animatedImg.remove();
            return;
        }
        const videoStartTs = computeVideoStartTs(editorResult);
        // Paint the avatar canvas with the real cover thumb (sits behind the preview).
        const thumbImg = yield createImageAndURLFromBlob(resultPayload.thumb.blob);
        if (thumbImg.ok) {
            const [width, height] = snapToViewport(1, editorResult.width, editorResult.height);
            [canvas.width, canvas.height] = [width, height];
            const ctx = canvas.getContext('2d');
            ctx.drawImage(thumbImg.img, 0, 0, width, height);
            revokeObjectURL(thumbImg.url);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
            ctx.fillRect(0, 0, width, height);
        }
        onChange({
            file: () => appDownloadManager.upload(resultPayload.thumb.blob, 'cover.jpg'),
            video: () => appDownloadManager.upload(resultPayload.blob, 'avatar.mp4'),
            videoStartTs
        });
        // Drop the ring and fade the preview out to reveal the canvas thumb.
        ringCleanup === null || ringCleanup === void 0 ? void 0 : ringCleanup();
        if (animatedImg) {
            yield animatedImg.animate({
                opacity: [1, 0]
            }, {
                duration: 200,
                fill: 'forwards'
            }).finished;
            animatedImg.remove();
        }
    });
}
// Mounts a render-progress ring centered over `anchor` (the preview that has
// just flown into the avatar). Returns a cleanup that unmounts it (tearing down
// the reactive read of the progress signal).
function spawnAvatarProgressRing(anchor, creationProgress) {
    if (!creationProgress)
        return () => { };
    const bcr = anchor.getBoundingClientRect();
    const container = document.createElement('div');
    container.style.cssText =
        `position:fixed;left:${bcr.left + bcr.width / 2}px;top:${bcr.top + bcr.height / 2}px;` +
            `width:${bcr.width}px;height:${bcr.height}px;transform:translate(-50%, -50%);` +
            'z-index:1001;pointer-events:none';
    getOverlayRoot().append(container);
    const dispose = render(() => RenderProgressCircle({ creationProgress }), container);
    return () => {
        dispose();
        container.remove();
    };
}
