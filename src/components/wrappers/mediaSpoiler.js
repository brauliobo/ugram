var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import cancelEvent from '@helpers/dom/cancelEvent';
import safePlay from '@helpers/dom/safePlay';
import getImageFromStrippedThumb from '@helpers/getImageFromStrippedThumb';
import { i18n } from '@lib/langPack';
import rootScope from '@lib/rootScope';
import useContentSettings from '@stores/contentSettings';
import confirmationPopup from '@components/confirmationPopup';
import DotRenderer from '@components/dotRenderer';
import Icon from '@components/icon';
import { AgeVerificationPopup } from '@components/popups/ageVerification';
import SetTransition from '@components/singleTransition';
import { toastNew } from '@components/toast';
const sensitiveSpoilers = new Set();
export function clearSensitiveSpoilers() {
    for (const spoiler of sensitiveSpoilers) {
        toggleMediaSpoiler({
            mediaSpoiler: spoiler,
            reveal: true,
            destroyAfter: true
        });
    }
    sensitiveSpoilers.clear();
}
export function toggleMediaSpoiler(options) {
    const { mediaSpoiler, reveal, destroyAfter } = options;
    SetTransition({
        element: mediaSpoiler,
        forwards: reveal,
        className: 'is-revealing',
        duration: 250,
        onTransitionEnd: () => {
            if (reveal && destroyAfter) {
                mediaSpoiler.remove();
                mediaSpoiler.middlewareHelper.destroy();
            }
        }
    });
}
function revealSpoilerWithAnimation(options) {
    const { mediaSpoiler, event } = options;
    const thumbnailCanvas = mediaSpoiler.querySelector('canvas.media-spoiler-thumbnail');
    const canvas = mediaSpoiler.querySelector('canvas.canvas-dots');
    const controls = DotRenderer.getImageSpoilerByElement(canvas);
    if (!controls || !thumbnailCanvas)
        return false;
    const result = controls.revealWithAnimation(event, thumbnailCanvas);
    if (!result)
        return false;
    return result.then(() => {
        var _a, _b, _c;
        (_a = mediaSpoiler === null || mediaSpoiler === void 0 ? void 0 : mediaSpoiler.remove) === null || _a === void 0 ? void 0 : _a.call(mediaSpoiler);
        (_c = (_b = mediaSpoiler === null || mediaSpoiler === void 0 ? void 0 : mediaSpoiler.middlewareHelper) === null || _b === void 0 ? void 0 : _b.destroy) === null || _c === void 0 ? void 0 : _c.call(_b);
    });
}
export function onMediaSpoilerClick(options) {
    const { mediaSpoiler, event } = options;
    const contentSettings = useContentSettings();
    cancelEvent(event);
    if (mediaSpoiler.classList.contains('is-revealing') || mediaSpoiler.dataset.isRevealing) {
        return;
    }
    if (mediaSpoiler.dataset.isSensitive) {
        if (!contentSettings.sensitiveCanChange()) {
            toastNew({ langPackKey: 'SensitiveContentUnavailable' });
            return;
        }
        if (contentSettings.needAgeVerification() && !contentSettings.ageVerified()) {
            AgeVerificationPopup.create().then((verified) => {
                if (verified) {
                    clearSensitiveSpoilers();
                }
            });
            return;
        }
        confirmationPopup({
            titleLangKey: '18Plus',
            descriptionLangKey: 'SensitiveContentDesc',
            button: {
                langKey: 'SensitiveContentConfirm'
            },
            checkbox: {
                text: 'SensitiveContentRemember'
            }
        }).then((remember) => {
            if (remember) {
                rootScope.managers.appPrivacyManager.setContentSettings({ sensitive_enabled: true });
                clearSensitiveSpoilers();
                return;
            }
            delete mediaSpoiler.dataset.isSensitive;
            onMediaSpoilerClick(options);
        });
        return;
    }
    const video = mediaSpoiler.parentElement.querySelector('video');
    if (video && !mediaSpoiler.parentElement.querySelector('.video-play')) {
        video.autoplay = true;
        safePlay(video);
    }
    if (revealSpoilerWithAnimation({ mediaSpoiler, event })) {
        mediaSpoiler.dataset.isRevealing = 'true';
        return;
    }
    toggleMediaSpoiler({
        mediaSpoiler,
        reveal: true,
        destroyAfter: true
    });
}
function wrapMediaSpoilerWithImage(options) {
    const { middleware, image } = options;
    if (!middleware()) {
        return;
    }
    image.classList.add('media-spoiler-thumbnail');
    const container = document.createElement('div');
    container.classList.add('media-spoiler-container');
    container.middlewareHelper = middleware.create();
    const { canvas, readyResult } = DotRenderer.create(Object.assign(Object.assign({}, options), { middleware: container.middlewareHelper.get() }));
    container.append(image, canvas);
    return { container, readyResult };
}
export function hasSensitiveSpoiler(container) {
    return container.querySelector('.media-spoiler-container[data-is-sensitive]') != null;
}
export default function wrapMediaSpoiler(options) {
    return __awaiter(this, void 0, void 0, function* () {
        const { media, sensitive } = options;
        const sizes = media.sizes || media.thumbs;
        const thumb = sizes.find((size) => size._ === 'photoStrippedSize');
        if (!thumb) {
            return;
        }
        const { image, loadPromise } = getImageFromStrippedThumb(media, thumb, true);
        yield loadPromise;
        const { container, readyResult } = wrapMediaSpoilerWithImage(Object.assign(Object.assign({}, options), { image }));
        if (sensitive) {
            const div = document.createElement('div');
            div.classList.add('sensitive-content-warning');
            div.replaceChildren(Icon('eyecross_outline'), i18n('18Plus'));
            container.prepend(div);
            container.dataset.isSensitive = 'true';
            sensitiveSpoilers.add(container);
            options.middleware.onClean(() => {
                sensitiveSpoilers.delete(container);
            });
        }
        if (readyResult instanceof Promise) {
            yield readyResult;
        }
        return container;
    });
}
