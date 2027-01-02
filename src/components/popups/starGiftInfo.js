export function AttributeValue({name}) {
  const element = document.createElement('span');
  element.className = 'popup-star-gift-info-attribute-value';
  element.textContent = name || '';
  return element;
}

export default class PopupStarGiftInfo {
  constructor(options = {}) {
    this.options = options;
    void import('./starGiftInfoImpl').then(({default: Impl}) => {
      this._impl = new Impl(options);
    });
  }

  hide() {
    this._impl?.hide?.();
  }

  static async open(gift, options = {}) {
    const {default: Impl} = await import('./starGiftInfoImpl');
    return Impl.open(gift, options);
  }
}
