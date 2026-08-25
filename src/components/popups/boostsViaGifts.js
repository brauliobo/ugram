import LegacyPopupBoostsViaGifts, {BoostsConfirmButton} from './boostsViaGiftsLegacy';

export {BoostsConfirmButton};

export default class PopupBoostsViaGifts {
  constructor(...args) {
    this.legacy = new LegacyPopupBoostsViaGifts(...args);
  }

  show(...args) {
    this.legacy.show(...args);
    return this;
  }

  hide(...args) {
    return this.legacy.hide(...args);
  }

  addEventListener(...args) {
    return this.legacy.addEventListener(...args);
  }

  forceHide(...args) {
    return this.legacy.forceHide(...args);
  }
}
