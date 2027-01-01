import {VueRegionMode} from '@/vue';
import rootScope from '@lib/rootScope';
import {createVuePopup} from './vuePopupLifecycle';
import ChooseGiftPopup from './ChooseGiftPopup.vue';
import backend from '@backend';

export default class PopupChooseGift {
  constructor(options = {}) {
    this.options = options;
    this.selected = [];
    this.deselected = [];
    this.popup = createVuePopup({
      className: 'popup-choose-gift',
      closable: true,
      layoutComponent: ChooseGiftPopup,
      layoutProps: {
        ...options,
        items: [],
        loading: true,
        selected: this.selected,
        deselected: this.deselected,
        onToggle: (gift) => this.toggle(gift),
        onConfirm: () => this.finish(),
        onCancel: () => this.cancel()
      },
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'choose-gift-popup'
    });
    this.popup.addEventListener('close', () => {
      if(!this.finished) this.finish(null);
    });
    void this.load();
  }

  async load() {
    try {
      const result = await backend.payments.getProfileGifts({
        peerId: this.options.peerId,
        offset: '',
        sort: 'date',
        unlimited: true,
        limited: true,
        upgradable: true,
        unique: true,
        displayed: true,
        hidden: true,
        withCollections: false,
        limit: 99
      });
      this.items = result.gifts || [];
      this.popup.setLayoutProps({
        ...this.options,
        items: this.items,
        loading: false,
        selected: this.selected,
        deselected: this.deselected,
        onToggle: (gift) => this.toggle(gift),
        onConfirm: () => this.finish(),
        onCancel: () => this.cancel()
      });
    } catch(error) {
      this.popup.setError(error);
    }
  }

  toggle(gift) {
    const selectedCollectionId = this.options.selectedCollectionId;
    const belongsToCollection = selectedCollectionId &&
      backend.model.gift.savedDetails(gift.saved)?.collectionIds?.includes(selectedCollectionId);
    const list = belongsToCollection ? this.deselected : this.selected;
    const index = list.indexOf(gift);
    if(index === -1) list.push(gift);
    else list.splice(index, 1);
    this.popup.setLayoutProps({
      ...this.popup.getSnapshot().layoutProps,
      selected: [...this.selected],
      deselected: [...this.deselected]
    });
  }

  finish(result = {selected: this.selected, deselected: this.deselected}) {
    if(this.finished) return;
    this.finished = true;
    this.popup.dispatchEvent('finish', result);
    this.popup.hide();
  }

  cancel() {
    this.finish(null);
  }

  show() {
    this.popup.show();
    return this;
  }

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }

  hide() {
    this.popup.hide();
  }

  forceHide() {
    this.popup.forceHide();
  }

  destroy() {
    this.popup.destroy();
  }
}
