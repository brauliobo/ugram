/** `contentEditable` and `isContentEditable`, which jsdom leaves out: they reflect the attribute. */
export function installContentEditable() {
  Object.defineProperties(HTMLElement.prototype, {
    contentEditable: {
      configurable: true,
      get() {
        return this.getAttribute('contenteditable') ?? 'inherit';
      },
      set(value) {
        value === 'inherit' ? this.removeAttribute('contenteditable') : this.setAttribute('contenteditable', value);
      }
    },
    isContentEditable: {
      configurable: true,
      get() {
        const host = this.closest('[contenteditable]');
        return !!host && host.getAttribute('contenteditable') !== 'false';
      }
    }
  });
}
