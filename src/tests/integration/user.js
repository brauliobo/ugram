import {onClosePage} from './browser';

/**
 * What a user does and sees. Waiting is event driven: a `MutationObserver` re-reads the
 * page, and a mock server failure rejects the wait at once.
 */
export function until(server, what, read) {
  const found = read();
  if(found) {
    return Promise.resolve(found);
  }

  return new Promise((resolve, reject) => {
    let done;
    const check = (request, error) => {
      const found = !error && read();
      if(error || found) {
        done();
        error ? reject(error) : resolve(found);
      }
    };
    const observer = new MutationObserver(() => check());
    const unreg = onClosePage(() => {
      observer.disconnect();
      server.watchers.delete(check);
      waiting.delete(what);
    });
    done = () => {
      unreg();
      observer.disconnect();
      server.watchers.delete(check);
      waiting.delete(what);
    };
    waiting.add(what);
    observer.observe(document, {subtree: true, childList: true, characterData: true, attributes: true});
    server.watchers.add(check);
  });
}

/** Descriptions of the waits still open, to report when a test times out. */
export const waiting = new Set();

const textOf = (element) => element.textContent.replace(/\s+/g, ' ').trim();

export const all = (selector, text) => [...document.querySelectorAll(selector)]
.filter((element) => text === undefined || textOf(element).includes(text));

export const texts = (selector) => all(selector).map(textOf);

export function user(server) {
  const see = (selector, text) => until(server, `see ${selector} "${text ?? ''}"`, () => all(selector, text)[0]);
  return {
    see,
    gone: (selector, text) => until(server, `${selector} "${text ?? ''}" gone`, () => !all(selector, text).length),
    async click(selector, text) {
      const element = await see(selector, text);
      for(const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
        element.dispatchEvent(new MouseEvent(type, {bubbles: true, cancelable: true, button: 0}));
      }
      return element;
    },
    async contextMenu(selector, text) {
      const element = await see(selector, text);
      element.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, button: 2}));
      return element;
    },
    async type(selector, value) {
      const element = await see(selector);
      element.focus();
      if(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
        element.value = value;
      } else {
        element.textContent = value;
        const node = element.firstChild;
        if(node) {
          const range = document.createRange();
          range.setStart(node, node.textContent.length);
          range.collapse(true);
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
        }
      }
      element.dispatchEvent(new InputEvent('input', {bubbles: true, inputType: 'insertText', data: value}));
      return element;
    },
    async press(selector, key) {
      const element = await see(selector);
      for(const type of ['keydown', 'keyup']) {
        element.dispatchEvent(new KeyboardEvent(type, {bubbles: true, cancelable: true, key, code: key}));
      }
    },
    async scrollToEnd(selector) {
      const element = await see(selector);
      Object.defineProperty(element, 'clientHeight', {value: 400, configurable: true});
      Object.defineProperty(element, 'scrollHeight', {value: 1000, configurable: true});
      Object.defineProperty(element, 'scrollTop', {value: 900, configurable: true});
      element.dispatchEvent(new Event('scroll'));
      return element;
    }
  };
}
