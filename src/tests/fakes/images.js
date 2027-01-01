/** jsdom never decodes images; a browser fires `load` some time after `src` is set. */
export function installImages() {
  const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  Object.defineProperty(HTMLImageElement.prototype, 'src', {
    ...src,
    set(value) {
      src.set.call(this, value);
      queueMicrotask(() => this.dispatchEvent(new Event('load')));
    }
  });
  for(const prop of ['naturalWidth', 'naturalHeight']) {
    const desc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, prop);
    Object.defineProperty(HTMLImageElement.prototype, prop, {
      configurable: true,
      get() {
        return (desc?.get ? desc.get.call(this) : 0) || (this.getAttribute('src') ? 100 : 0);
      }
    });
  }
  HTMLImageElement.prototype.decode = () => Promise.resolve();
}
