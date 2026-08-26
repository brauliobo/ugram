import {VueRegionMode} from '@/vue';
import rootScope from '@lib/rootScope';
import {createVuePopup} from './vuePopupLifecycle';
import StarGiftCraftPopup from './StarGiftCraftPopup.vue';

export default class PopupStarGiftCraft {
  constructor(options = {}) {
    this.options = options;
    this.state = {loading: true, error: undefined, gifts: [], selected: []};
    this.popup = createVuePopup({
      className: 'popup-star-gift-craft',
      closable: true,
      layoutComponent: StarGiftCraftPopup,
      layoutProps: this.layoutProps(),
      managers: rootScope.managers,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'star-gift-craft-popup'
    });
  }

  layoutProps() {
    return {
      ...this.options,
      ...this.state,
      onToggle: (index) => this.toggle(index),
      onSubmit: () => this.craft(),
      onReload: () => this.load()
    };
  }

  update(patch) {
    this.state = {...this.state, ...patch};
    this.popup.setLayoutProps(this.layoutProps());
  }

  async load() {
    this.update({error: undefined, loading: true});
    try {
      const result = await this.popup.managers.appGiftsManager.getCraftStarGifts({giftId: this.options.giftId, limit: 50});
      this.update({loading: false, gifts: result.gifts || []});
      return result;
    } catch(error) {
      this.update({loading: false, error});
      return undefined;
    }
  }

  toggle(index) {
    const selected = this.state.selected.slice();
    const current = selected.indexOf(index);
    if(current === -1)
      selected.push(index);
    else
      selected.splice(current, 1);
    this.update({selected});
  }

  async craft() {
    const gifts = this.state.selected.map((index) => this.state.gifts[index]).filter(Boolean);
    if(!gifts.length)
      return;
    await this.popup.managers.appGiftsManager.craftStarGift(gifts);
    this.popup.hide();
  }

  async show() {
    this.popup.show();
    await this.load();
    return this;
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

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }
}

export function createStarGiftCraftPopup(options) {
  const popup = new PopupStarGiftCraft(options);
  void popup.show();
  return popup;
}
