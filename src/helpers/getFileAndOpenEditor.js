import IMAGE_MIME_TYPES_SUPPORTED from '@environment/imageMimeTypesSupport';
import VIDEO_MIME_TYPES_SUPPORTED from '@environment/videoMimeTypesSupport';
import { createImageAndURLFromBlob } from '@helpers/createImageAndURLFromBlob';
import { getAppWindow } from '@helpers/appWindow';
import { createObjectURL, revokeObjectURL } from '@helpers/objectUrl';
import rootScope from '@lib/rootScope';
export async function getFileAndOpenEditor({ onFinish, onClose, dontCreatePreview, isEditingForAvatar, isEditingForumAvatar, canImageResultInGIF = false, acceptMediaTypes = ['photo'], shouldOpenEditor, onSkipEditor, managers = rootScope.managers }) {
    const input = createHiddenFileInput(acceptMediaTypes);
    document.body.append(input);
    const file = await getFileFromInput(input).finally(() => {
        input.remove();
    });
    if (!file)
        return;
    if (shouldOpenEditor && !(await shouldOpenEditor(file))) {
        onSkipEditor === null || onSkipEditor === void 0 ? void 0 : onSkipEditor(file);
        return;
    }
    const isVideo = file.type.startsWith('video/');
    let mediaSrc;
    if (isVideo) {
        mediaSrc = createObjectURL(file);
    }
    else {
        const imgResult = await createImageAndURLFromBlob(file); // make sure to render the image to know if it's valid
        if (!imgResult.ok)
            return;
        mediaSrc = imgResult.url;
    }
    let openMediaEditorFromMediaRaw;
    try {
        ({ openMediaEditorFromMediaRaw } = await import('@components/mediaEditor'));
    }
    catch (error) {
        revokeObjectURL(mediaSrc);
        throw error;
    }
    return openMediaEditorFromMediaRaw({
        isEditingForAvatar,
        isEditingForumAvatar,
        canFinishWithoutChanges: true,
        canImageResultInGIF,
        getMediaBlob: async () => { return file; },
        managers,
        mediaSrc,
        mediaType: isVideo ? 'video' : 'image',
        // Editing an avatar with a video → avatar-video mode (≤10s trim, forced mute,
        // cover-frame picker). Non-avatar callers are unaffected.
        isVideoAvatarMode: isEditingForAvatar && isVideo,
        initialTab: isVideo ? 'adjustments' : 'crop',
        onEditFinish: (editorResult) => onFinish({ editorResult, originalFile: file }),
        dontCreatePreview,
        onClose: (hasGif) => {
            revokeObjectURL(mediaSrc);
            onClose?.(hasGif);
        }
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
