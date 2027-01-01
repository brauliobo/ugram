import {BoostsConfirmButton, BoostsViaGiftsController} from './boostsViaGiftsController';

export {BoostsConfirmButton};

export default class PopupBoostsViaGifts {
  constructor(...args) {
    this.legacy = new BoostsViaGiftsController(...args);
  }

  show(...args) {
    this.showPromise ??= this.legacy.show(...args);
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
