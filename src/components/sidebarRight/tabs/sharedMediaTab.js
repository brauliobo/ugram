import {SliderSuperTab} from '@components/slider';
import backend from '@backend';

export async function applyProfileElements(tab, shouldApply) {
  const callback = await tab.fillProfileElements();
  if(!shouldApply || shouldApply()) {
    callback?.();
  }
}

export default class AppSharedMediaTab extends SliderSuperTab {
  _render() {
    if(this._renderPromise) return this._renderPromise;
    this._renderPromise = import('./sharedMedia').then(({default: initSharedMedia}) => {
      initSharedMedia(this);
    });
    return this._renderPromise;
  }

  init() {
    return this._render();
  }

  setPeer(peerId, threadId) {
    if(this.peerId === peerId && this.threadId === threadId) return false;
    this.peerId = peerId;
    this.threadId = threadId;
    this.noProfile ??= peerId === backend.session.peekMyId();
    this.peerChanged = true;
    if(this._impl) this._impl.setQuery();
    else this._render().then(() => this._impl.setQuery());
    return true;
  }

  fillProfileElements() {
    if(this._impl) return this._impl.fillProfileElements();
    return this._render().then(() => this._impl.fillProfileElements());
  }

  loadSidebarMedia(single, justLoad) {
    if(this._impl) return this._impl.loadSidebarMedia(single, justLoad);
    return this._render().then(() => this._impl.loadSidebarMedia(single, justLoad));
  }

  setSearchTab(type) {
    if(this._impl) return this._impl.setSearchTab(type);
    this._render().then(() => this._impl.setSearchTab(type));
  }

  setLoadMutex(promise) {
    if(this._impl) return this._impl.setLoadMutex(promise);
    this._render().then(() => this._impl.setLoadMutex(promise));
  }

  onOpenAfterTimeout() {
    super.onOpenAfterTimeout();
    this.scrollable.onScroll();
  }

  onCloseAfterTimeout() {
    super.onCloseAfterTimeout();
    if(this.destroyable) {
      this.searchSuper?.destroy();
    }
    this._dispose?.();
    this._dispose = undefined;
  }

  destroy() {
    this.destroyable = true;
    this.onCloseAfterTimeout();
  }

  static async open(slider, peerId, noProfile) {
    const tab = slider.createTab(AppSharedMediaTab, true);
    tab.noProfile = noProfile;
    tab.isFirst = true;
    tab.setPeer(peerId);
    await applyProfileElements(tab);
    await tab.loadSidebarMedia(true);
    return tab.open();
  }
}
