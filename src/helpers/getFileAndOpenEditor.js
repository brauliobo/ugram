var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import IMAGE_MIME_TYPES_SUPPORTED from '@environment/imageMimeTypesSupport';
import VIDEO_MIME_TYPES_SUPPORTED from '@environment/videoMimeTypesSupport';
import { createImageAndURLFromBlob } from '@helpers/createImageAndURLFromBlob';
import { getAppWindow } from '@helpers/appWindow';
import { createObjectURL, revokeObjectURL } from '@helpers/objectUrl';
import rootScope from '@lib/rootScope';
export function getFileAndOpenEditor(_a) {
    return __awaiter(this, arguments, void 0, function* ({ onFinish, dontCreatePreview, isEditingForAvatar, isEditingForumAvatar, canImageResultInGIF = false, acceptMediaTypes = ['photo'], shouldOpenEditor, onSkipEditor }) {
        const input = createHiddenFileInput(acceptMediaTypes);
        document.body.append(input);
        const file = yield getFileFromInput(input).finally(() => {
            input.remove();
        });
        if (!file)
            return;
        if (shouldOpenEditor && !(yield shouldOpenEditor(file))) {
            onSkipEditor === null || onSkipEditor === void 0 ? void 0 : onSkipEditor(file);
            return;
        }
        const isVideo = file.type.startsWith('video/');
        let mediaSrc;
        if (isVideo) {
            mediaSrc = createObjectURL(file);
        }
        else {
            const imgResult = yield createImageAndURLFromBlob(file); // make sure to render the image to know if it's valid
            if (!imgResult.ok)
                return;
            mediaSrc = imgResult.url;
        }
        let openMediaEditorFromMediaRaw;
        try {
            ({ openMediaEditorFromMediaRaw } = yield import('@components/mediaEditor'));
        }
        catch (error) {
            revokeObjectURL(mediaSrc);
            throw error;
        }
        openMediaEditorFromMediaRaw({
            isEditingForAvatar,
            isEditingForumAvatar,
            canFinishWithoutChanges: true,
            canImageResultInGIF,
            getMediaBlob: () => __awaiter(this, void 0, void 0, function* () { return file; }),
            managers: rootScope.managers,
            mediaSrc,
            mediaType: isVideo ? 'video' : 'image',
            // Editing an avatar with a video → avatar-video mode (≤10s trim, forced mute,
            // cover-frame picker). Non-avatar callers are unaffected.
            isVideoAvatarMode: isEditingForAvatar && isVideo,
            initialTab: isVideo ? 'adjustments' : 'crop',
            onEditFinish: (editorResult) => onFinish({ editorResult, originalFile: file }),
            dontCreatePreview,
            onClose: () => revokeObjectURL(mediaSrc)
        });
    });
}
function createHiddenFileInput(acceptMediaTypes) {
    const input = document.createElement('input');
    input.type = 'file';
    input.style.display = 'none';
    const mimeTypes = [];
    if (acceptMediaTypes.includes('photo'))
        mimeTypes.push(...IMAGE_MIME_TYPES_SUPPORTED);
    if (acceptMediaTypes.includes('video'))
        mimeTypes.push(...VIDEO_MIME_TYPES_SUPPORTED);
    input.accept = mimeTypes.join(',');
    return input;
}
function getFileFromInput(input) {
    const promise = new Promise((resolve) => {
        input.addEventListener('change', () => {
            var _a;
            const file = (_a = input.files) === null || _a === void 0 ? void 0 : _a[0];
            resolve(file);
        });
        // Resolve the promise if the user cancels the file selection — active window (the PiP when popped)
        getAppWindow().addEventListener('focus', () => {
            // It seems like the focus event fires before the change event, so we need to wait a bit before resolving
            setTimeout(() => {
                input.remove();
                resolve();
            }, 1000);
        }, { once: true });
    });
    input.click();
    return promise;
}
