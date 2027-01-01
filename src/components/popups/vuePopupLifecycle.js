import {markRaw} from 'vue';
import animationIntersector from '@components/animationIntersector';
import appNavigationController from '@components/appNavigationController';
import NativePopup from '@components/popups/NativePopup.vue';
import {mountVueRegion, VueRegionMode} from '@/vue';
import {getOverlayRoot} from '@helpers/appWindow';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import {addFullScreenListener, getFullScreenElement} from '@helpers/dom/fullScreen';
import EventListenerBase from '@helpers/eventListenerBase';
import {getApiErrorType} from '@helpers/isDeletedOrUnavailableError';
import ListenerSetter from '@helpers/listenerSetter';
import {getMiddleware} from '@helpers/middleware';
import liteMode from '@helpers/liteMode';
import overlayCounter from '@helpers/overlayCounter';
import rootScope from '@lib/rootScope';

const CLOSE_TRANSITION_MS = 250;

function getPopupRoot() {
  return getFullScreenElement() || getOverlayRoot();
}

function normalizeButtons(buttons = []) {
  return buttons.map((button, index) => ({
    ...button,
    id: button.id || `action-${index}`
  }));
}

function normalizeError(error) {
  const apiType = getApiErrorType(error);
  if(apiType) return apiType;
  return String(error || 'Unable to complete this action.');
}

export class VuePopupLifecycle extends EventListenerBase {
  constructor(options = {}) {
    super(false);
    this.options = options;
    this.animateApp = options.animateApp !== false;
    this.useNavigation = options.navigation !== false;
    this.middlewareHelper = getMiddleware();
    this.listenerSetter = new ListenerSetter();
    this.subscribers = new Set();
    this.snapshot = {
      bodyComponent: options.bodyComponent ? markRaw(options.bodyComponent) : undefined,
      bodyProps: options.bodyProps || {},
      buttons: normalizeButtons(options.buttons),
      checkboxes: options.checkboxes || [],
      checkedKeys: new Set(options.checkedKeys || []),
      className: options.className || '',
      closable: !!options.closable,
      containerAttrs: options.containerAttrs || {},
      containerClass: options.containerClass || '',
      description: options.description,
      descriptionArgs: options.descriptionArgs,
      descriptionLangKey: options.descriptionLangKey,
      error: undefined,
      hiding: false,
      keepBodyWhileLoading: !!options.keepBodyWhileLoading,
      loading: !!options.loading,
      layoutComponent: options.layoutComponent ? markRaw(options.layoutComponent) : undefined,
      layoutProps: options.layoutProps || {},
      mode: options.mode || VueRegionMode.PURE_VAPOR,
      overlayClosable: options.overlayClosable !== false,
      peerId: options.peerId,
      radioOptions: options.radioOptions || [],
      rtl: options.rtl,
      selectedRadio: options.selectedRadio,
      showAvatar: options.showAvatar !== false,
      testId: options.testId || 'native-popup',
      threadId: options.threadId,
      title: options.title,
      titleArgs: options.titleArgs,
      titleLangKey: options.titleLangKey,
      communityId: options.communityId,
      communityPeerId: options.communityPeerId,
      communityTitle: options.communityTitle || '',
      meAsNotes: !!options.meAsNotes,
      visible: false
    };
    this.destroyed = false;
    this.shown = false;
    this.animate = true;
    this.hideWithCallback = (callback) => {
      this.addEventListener('closeAfterTimeout', callback, {once: true});
      this.hide();
    };
  }

  get middleware() {
    return this.middlewareHelper.get();
  }

  getSnapshot() {
    return this.snapshot;
  }

  subscribe(listener) {
    this.subscribers.add(listener);
    return () => this.subscribers.delete(listener);
  }

  update(patch) {
    this.snapshot = {...this.snapshot, ...patch};
    for(const listener of this.subscribers) listener(this.snapshot);
  }

  attach(element, container) {
    this.element = element;
    this.container = container;
    this.options.containerRef?.(container);
  }

  setBodyProps(bodyProps) {
    this.update({bodyProps: {...this.snapshot.bodyProps, ...bodyProps}});
  }

  setLayoutProps(layoutProps) {
    this.update({layoutProps: {...this.snapshot.layoutProps, ...layoutProps}});
  }

  setLoading(loading) {
    this.update({loading: !!loading, error: loading ? undefined : this.snapshot.error});
  }

  setError(error) {
    this.update({error: error ? normalizeError(error) : undefined, loading: false});
  }

  selectRadio(value) {
    this.update({selectedRadio: value});
  }

  toggleCheckbox(key, checked) {
    const checkedKeys = new Set(this.snapshot.checkedKeys);
    if(checked) checkedKeys.add(key);
    else checkedKeys.delete(key);
    this.update({checkedKeys});
  }

  getDefaultButton() {
    return this.snapshot.buttons.find((button) => button.isDefault) ||
      this.snapshot.buttons.find((button) => !button.isCancel);
  }

  async runDefaultAction(event) {
    const button = this.getDefaultButton();
    if(button) await this.runButton(button, event);
  }

  async runButton(button, event) {
    if(this.snapshot.loading || this.destroyed) return false;
    this.update({error: undefined});
    let result;
    try {
      result = button.callback?.(
        event,
        new Set(this.snapshot.checkedKeys),
        this.snapshot.selectedRadio
      );
      if(result && typeof result.then === 'function') {
        this.update({loading: true});
        result = await result;
      }
    } catch(error) {
      this.setError(error);
      return false;
    }
    if(result === false) {
      this.update({loading: false});
      return false;
    }
    this.update({loading: false});
    this.hide();
    return true;
  }

  requestClose() {
    if(this.snapshot.loading || this.destroyed) return false;
    this.hide();
    return true;
  }

  show(animate = true) {
    if(this.shown || this.destroyed) return this;
    const effectiveAnimate = !!animate && liteMode.isAvailable('animations');
    this.shown = true;
    this.animate = effectiveAnimate;
    this.restoreFocus = document.activeElement;
    this.host = document.createElement('div');
    this.host.className = 'vue-popup-host';
    this.host.dataset.vueMountOwner = this.snapshot.testId;
    getPopupRoot().append(this.host);
    if(this.useNavigation) {
      this.navigationItem = {
        type: 'popup',
        onEscape: () => !this.snapshot.loading,
        onPop: () => {
          if(this.snapshot.loading) return false;
          this.destroy();
          return true;
        }
      };
      appNavigationController.pushItem(this.navigationItem);
    }
    blurActiveElement();
    overlayCounter.isOverlayActive = true;
    if(this.animateApp) animationIntersector.checkAnimations2(true);
    addFullScreenListener(document.body, () => {
      if(this.host?.isConnected && this.host.parentElement !== getPopupRoot()) {
        getPopupRoot().append(this.host);
      }
    }, this.listenerSetter);
    this.update({visible: true});
    this.mountHandle = mountVueRegion({
      mode: this.snapshot.mode,
      component: NativePopup,
      target: this.host,
      props: {controller: this, animate: effectiveAnimate}
    });
    return this;
  }

  hide() {
    if(this.destroyed) return;
    if(this.navigationItem) appNavigationController.backByItem(this.navigationItem);
    else this.destroy();
  }

  forceHide() {
    this.destroy();
  }

  destroy() {
    if(this.destroyed) return;
    this.destroyed = true;
    this.dispatchEvent('close');
    this.update({hiding: true, loading: false});
    this.listenerSetter.removeAll();
    this.middlewareHelper.destroy();
    if(this.shown) overlayCounter.isOverlayActive = false;
    if(this.navigationItem) appNavigationController.removeItem(this.navigationItem);
    this.navigationItem = undefined;
    const closeDelay = this.animate && liteMode.isAvailable('animations') ? CLOSE_TRANSITION_MS : 0;
    window.setTimeout(() => {
      this.mountHandle?.unmount();
      this.mountHandle = undefined;
      this.host?.remove();
      this.host = undefined;
      this.element = undefined;
      this.container = undefined;
      this.update({visible: false, hiding: false});
      if(this.animateApp) animationIntersector.checkAnimations2(false);
      const restoreFocus = this.restoreFocus;
      this.restoreFocus = undefined;
      if(restoreFocus?.isConnected && typeof restoreFocus.focus === 'function') restoreFocus.focus();
      this.dispatchEvent('closeAfterTimeout');
      this.cleanup();
      this.subscribers.clear();
    }, closeDelay);
  }
}

export function createVuePopup(options) {
  return new VuePopupLifecycle(options);
}

export function withCancelButton(buttons) {
  if(buttons.some((button) => button.isCancel)) return [...buttons];
  return [...buttons, {langKey: 'Cancel', isCancel: true}];
}

export default createVuePopup;
