/** Clipboard and `ClipboardItem` fake for jsdom tests, following the Async Clipboard spec. */
export class FakeClipboardItem {
  #items;

  constructor(items) {
    this.#items = {...items};
    this.types = Object.keys(this.#items);
  }

  static supports(type) {
    return ['text/plain', 'text/html', 'image/png'].includes(type);
  }

  async getType(type) {
    if(!(type in this.#items)) {
      throw new DOMException(`Type ${type} not found in ClipboardItem`, 'NotFoundError');
    }
    const value = await this.#items[type];
    return value instanceof Blob ? value : new Blob([String(value)], {type});
  }
}

export function installClipboard() {
  let entries = [];

  const clipboard = {
    async write(items) {
      entries = items;
      for(const item of items) {
        for(const type of item.types) {
          await item.getType(type);
        }
      }
    },
    async writeText(text) {
      entries = [new FakeClipboardItem({'text/plain': new Blob([String(text)], {type: 'text/plain'})})];
    },
    async read() {
      return entries.slice();
    },
    async readText() {
      if(!entries.length || !entries[0].types.includes('text/plain')) {
        return '';
      }
      const blob = await entries[0].getType('text/plain');
      return blob.text();
    },
    clear() {
      entries = [];
    }
  };

  globalThis.ClipboardItem = FakeClipboardItem;
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: clipboard
  });

  return clipboard;
}
