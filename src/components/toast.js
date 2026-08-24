import replaceContent from '@helpers/dom/replaceContent';
import OverlayClickHandler from '@helpers/overlayClickHandler';
import { getOverlayRoot } from '@helpers/appWindow';
import { i18n } from '@lib/langPack';
const toastsContainer = document.createElement('div');
toastsContainer.classList.add('toasts-container');
const toastEl = document.createElement('div');
toastEl.classList.add('toast');
let timeout;
const x = new OverlayClickHandler('toast');
x.addEventListener('toggle', (open) => {
    if (!open) {
        hideToast();
    }
});
export function hideToast() {
    x.close();
    toastEl.classList.remove('is-visible');
    timeout && clearTimeout(+timeout);
    timeout = window.setTimeout(() => {
        toastEl.remove();
        timeout = undefined;
    }, 200);
}
export function toast(content, onClose, duration = 3000) {
    x.close();
    replaceContent(toastEl, content);
    if (!toastEl.parentElement) {
        if (!toastsContainer.parentNode) {
            getOverlayRoot().append(toastsContainer);
        }
        toastsContainer.append(toastEl);
        void toastEl.offsetLeft; // reflow
    }
    toastEl.classList.add('is-visible');
    timeout && clearTimeout(+timeout);
    x.open(toastEl);
    timeout = window.setTimeout(hideToast, duration);
    if (onClose) {
        x.addEventListener('toggle', onClose, { once: true });
    }
}
export function toastNew(options) {
    toast(i18n(options.langPackKey, options.langPackArguments), options.onClose, options.duration);
}
