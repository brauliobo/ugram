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
  HTMLImageElement.prototype.decode = () => Promise.resolve();
}
