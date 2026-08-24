import sequentialDom from '@helpers/sequentialDom';
import { renderImageFromUrlPromise } from '@helpers/dom/renderImageFromUrl';
const UNMOUNT_THUMBS = true;
export default function renderMediaWithFadeIn({ container, media, url, needFadeIn, aspecter = container, thumbImage, fadeInElement = media, onRender, onRenderFinish, useRenderCache }) {
    if (needFadeIn) {
        fadeInElement.classList.add('fade-in');
    }
    const promise = renderImageFromUrlPromise(media, url, useRenderCache).then(() => {
        return sequentialDom.mutateElement(container, () => {
            aspecter === null || aspecter === void 0 ? void 0 : aspecter.append(media);
            if (needFadeIn) {
                onRender === null || onRender === void 0 ? void 0 : onRender();
                fadeInElement.addEventListener('animationend', () => {
                    sequentialDom.mutate(() => {
                        fadeInElement.classList.remove('fade-in');
                        UNMOUNT_THUMBS && (thumbImage === null || thumbImage === void 0 ? void 0 : thumbImage.remove());
                        container.classList.add('no-background');
                        onRenderFinish === null || onRenderFinish === void 0 ? void 0 : onRenderFinish();
                    });
                }, { once: true });
            }
            else {
                UNMOUNT_THUMBS && (thumbImage === null || thumbImage === void 0 ? void 0 : thumbImage.remove());
                container.classList.add('no-background');
                onRender === null || onRender === void 0 ? void 0 : onRender();
                onRenderFinish === null || onRenderFinish === void 0 ? void 0 : onRenderFinish();
            }
        });
    });
    // recordPromise(promise, 'renderImageWithFadeIn');
    return promise;
}
