export default class PopupPremium {
  constructor(options = {}) {
    this._options = options;
    this._promise = import('./premiumImpl').then(({default: Impl}) => {
      this._impl = new Impl(options);
      return this._impl;
    });
  }

  show(...args) {
    return this._promise.then((impl) => impl.show(...args));
  }

  hide() {
    this._impl?.hide?.();
  }

  static async show(...args) {
    const {default: Impl} = await import('./premiumImpl');
    return Impl.show(...args);
  }
}
