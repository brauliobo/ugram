export default class PopupSendGift {
  constructor(options = {}) {
    this.options = options;
    void import('./sendGiftImpl').then(({default: Impl}) => {
      this._impl = new Impl(options);
    });
  }

  hide() {
    this._impl?.hide?.();
  }
}
