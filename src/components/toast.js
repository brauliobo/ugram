import {mountVueRegion} from '@/vue';
import OverlayClickHandler from '@helpers/overlayClickHandler';
import {getOverlayRoot} from '@helpers/appWindow';
import {i18n} from '@lib/langPack';
import ToastBanner from '@/vue/components/ToastBanner.vue';

const toastsContainer = document.createElement('div');
toastsContainer.classList.add('toasts-container');
toastsContainer.dataset.vueMountOwner = 'toast';

let mountHandle;
let timeout;

const overlayClickHandler = new OverlayClickHandler('toast');
overlayClickHandler.addEventListener('toggle', (open) => {
  if(!open) {
    hideToast();
  }
});

function unmountToast() {
  if(!mountHandle) return;
  mountHandle.unmount();
  mountHandle = undefined;
}

function ensureMounted() {
  const overlayRoot = getOverlayRoot();
  if(!toastsContainer.parentNode || toastsContainer.parentNode !== overlayRoot) {
    overlayRoot.append(toastsContainer);
  }
  if(!mountHandle) {
    toastsContainer.textContent = '';
    mountHandle = mountVueRegion({
      component: ToastBanner,
      target: toastsContainer
    });
  }
  return mountHandle.instance;
}

export function hideToast() {
  overlayClickHandler.close();
  mountHandle?.instance.hide();
  if(timeout) {
    clearTimeout(+timeout);
  }
  timeout = window.setTimeout(() => {
    unmountToast();
    timeout = undefined;
  }, 200);
}

export function toast(content, onClose, duration = 3000) {
  overlayClickHandler.close();
  const instance = ensureMounted();
  instance.show(content);
  if(timeout) {
    clearTimeout(+timeout);
  }
  const toastEl = instance.getElement();
  overlayClickHandler.open(toastEl);
  timeout = window.setTimeout(hideToast, duration);
  if(onClose) {
    overlayClickHandler.addEventListener('toggle', onClose, {once: true});
  }
}

export function toastNew(options) {
  toast(i18n(options.langPackKey, options.langPackArguments), options.onClose, options.duration);
}
