import 'fake-indexeddb/auto';
import {Blob, File} from 'node:buffer';
import {webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {URL as NodeURL} from 'node:url';
import {IntersectionObserver} from '../fakes/intersectionObserver';
import {ResizeObserverMock} from '../mocks/resizeObserver';
import {matchMedia} from '../fakes/matchMedia';
import {CacheStorage} from '../fakes/cacheStorage';
import {installCanvas} from '../fakes/canvas';
import {installContentEditable} from '../fakes/contentEditable';
import {FileReader} from '../fakes/fileReader';
import {installAnimations} from '../fakes/animations';
import {installImages} from '../fakes/images';
import {LockManager} from '../fakes/locks';

vi.stubGlobal('IntersectionObserver', IntersectionObserver);
vi.stubGlobal('ResizeObserver', ResizeObserverMock);
vi.stubGlobal('matchMedia', matchMedia);
vi.stubGlobal('caches', new CacheStorage());
// A browser has one realm: what a message port or WebCrypto creates is an instance of the page's
// `Uint8Array`. Vitest's jsdom puts another realm's constructors in the globals.
const nodeRealm = (value) => structuredClone(value).constructor;
for(const name of ['Int8Array', 'Uint8Array', 'Uint8ClampedArray', 'Int16Array', 'Uint16Array', 'Int32Array',
  'Uint32Array', 'Float32Array', 'Float64Array', 'BigInt64Array', 'BigUint64Array']) {
  vi.stubGlobal(name, nodeRealm(new globalThis[name]()));
}
vi.stubGlobal('DataView', nodeRealm(new DataView(new ArrayBuffer(0))));
vi.stubGlobal('ArrayBuffer', nodeRealm(new ArrayBuffer(0)));
// jsdom's blobs cannot be structured-cloned across the manager ports; Node's can, as a browser's.
vi.stubGlobal('Blob', Blob);
vi.stubGlobal('File', File);
vi.stubGlobal('FileReader', FileReader);
URL.createObjectURL = NodeURL.createObjectURL.bind(NodeURL);
URL.revokeObjectURL = NodeURL.revokeObjectURL.bind(NodeURL);
vi.stubGlobal('crypto', webcrypto);
installCanvas();
installContentEditable();
installAnimations();
installImages();
Object.defineProperty(navigator, 'locks', {configurable: true, value: new LockManager()});

const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
document.body.innerHTML = /<body[^>]*>([\s\S]*)<\/body>/.exec(html)[1].replace(/<script[\s\S]*?<\/script>/g, '');

// Node has its own unusable `localStorage` global; the app must get jsdom's.
for(const name of ['localStorage', 'sessionStorage']) {
  const win = globalThis.jsdom?.window;
  if(win?.[name]) {
    Object.defineProperty(globalThis, name, {configurable: true, value: win[name]});
  }
}

// jsdom omits some SVG subclass globals that `instanceof` checks in DOM animation paths reference.
for(const name of ['SVGImageElement', 'SVGForeignObjectElement', 'SVGUseElement']) {
  if(typeof globalThis[name] === 'undefined') {
    vi.stubGlobal(name, globalThis.jsdom?.window?.[name] || class {});
  }
}

// In Chrome, inline `onclick="fn(this)"` resolves `fn` from `window` (the same object app scripts
// assign to); in Vitest's jsdom, `window` is `globalThis` while inline attributes execute against
// `jsdom.window`. Mirror runtime handlers registered on `window` just before dispatching clicks.
const nativeDispatchEvent = EventTarget.prototype.dispatchEvent;
EventTarget.prototype.dispatchEvent = function(event) {
  const onclick = event?.type === 'click' && this instanceof Element && this.getAttribute('onclick');
  const handler = onclick && /^([A-Za-z_$][\w$]*)\(/.exec(onclick)?.[1];
  if(handler && typeof globalThis[handler] === 'function' && globalThis.jsdom?.window) {
    globalThis.jsdom.window[handler] = globalThis[handler];
  }
  return nativeDispatchEvent.call(this, event);
};

// Browsers number their timers; Node returns objects, which cannot cross the manager ports.
// Closing a test page must also stop every pending timer, interval, animation frame, and
// observer so app background work never outlives jsdom teardown.
let pageClosed = false;
const activeTimeouts = new Set();
const activeImmediates = new Set();
const activeIntervals = new Set();
const activeAnimationFrames = new Set();
const activeIdleCallbacks = new Set();
const pageCleanups = new Set();
const pendingDynamicImports = new Set();

globalThis.__ugramTrackDynamicImport = (promise) => {
  pendingDynamicImports.add(promise);
  return promise.finally(() => {
    pendingDynamicImports.delete(promise);
  });
};

export async function settleDynamicImports() {
  while(pendingDynamicImports.size) {
    await Promise.allSettled([...pendingDynamicImports]);
  }
}

export function onClosePage(cleanup) {
  pageCleanups.add(cleanup);
  return () => pageCleanups.delete(cleanup);
}

export function openPage() {
  pageClosed = false;
  IntersectionObserver.closed = false;
}

export function closePage() {
  if(pageClosed) return;
  pageClosed = true;
  if(vi.isFakeTimers?.()) {
    vi.clearAllTimers();
    vi.useRealTimers();
  }
  IntersectionObserver.closePage();
  for(const cleanup of [...pageCleanups]) {
    cleanup();
  }
  pageCleanups.clear();
  for(const id of [...activeTimeouts]) {
    origClearTimeout(id);
  }
  activeTimeouts.clear();
  if(origClearImmediate) {
    for(const id of [...activeImmediates]) {
      origClearImmediate(id);
    }
  }
  activeImmediates.clear();
  for(const id of [...activeIntervals]) {
    origClearInterval(id);
  }
  activeIntervals.clear();
  for(const id of [...activeAnimationFrames]) {
    origCancelAnimationFrame(id);
  }
  activeAnimationFrames.clear();
  if(origCancelIdleCallback) {
    for(const id of [...activeIdleCallbacks]) {
      origCancelIdleCallback(id);
    }
  }
  activeIdleCallbacks.clear();
}

const origSetTimeout = globalThis.setTimeout.bind(globalThis);
const origClearTimeout = globalThis.clearTimeout.bind(globalThis);
const origSetImmediate = globalThis.setImmediate?.bind(globalThis);
const origClearImmediate = globalThis.clearImmediate?.bind(globalThis);
const origSetInterval = globalThis.setInterval.bind(globalThis);
const origClearInterval = globalThis.clearInterval.bind(globalThis);
const origRequestAnimationFrame = globalThis.requestAnimationFrame.bind(globalThis);
const origCancelAnimationFrame = globalThis.cancelAnimationFrame.bind(globalThis);
const origRequestIdleCallback = globalThis.requestIdleCallback?.bind(globalThis);
const origCancelIdleCallback = globalThis.cancelIdleCallback?.bind(globalThis);

globalThis.setTimeout = (fn, delay, ...args) => {
  if(pageClosed) return 0;
  let id;
  id = Number(origSetTimeout(() => {
    activeTimeouts.delete(id);
    if(!pageClosed && typeof fn === 'function') {
      fn(...args);
    }
  }, delay));
  activeTimeouts.add(id);
  return id;
};

globalThis.clearTimeout = (id) => {
  activeTimeouts.delete(Number(id));
  return origClearTimeout(id);
};

if(origSetImmediate && origClearImmediate) {
  globalThis.setImmediate = (fn, ...args) => {
    if(pageClosed) return 0;
    let id;
    id = origSetImmediate(() => {
      activeImmediates.delete(id);
      if(!pageClosed && typeof fn === 'function') {
        fn(...args);
      }
    });
    activeImmediates.add(id);
    return id;
  };

  globalThis.clearImmediate = (id) => {
    activeImmediates.delete(id);
    return origClearImmediate(id);
  };
}

globalThis.setInterval = (fn, delay, ...args) => {
  if(pageClosed) return 0;
  const id = Number(origSetInterval(() => {
    if(!pageClosed && typeof fn === 'function') {
      fn(...args);
    }
  }, delay));
  activeIntervals.add(id);
  return id;
};

globalThis.clearInterval = (id) => {
  activeIntervals.delete(Number(id));
  return origClearInterval(id);
};

globalThis.requestAnimationFrame = (fn) => {
  if(pageClosed) return 0;
  let id;
  id = Number(origRequestAnimationFrame((ts) => {
    activeAnimationFrames.delete(id);
    if(!pageClosed && typeof fn === 'function') {
      fn(ts);
    }
  }));
  activeAnimationFrames.add(id);
  return id;
};

globalThis.cancelAnimationFrame = (id) => {
  activeAnimationFrames.delete(Number(id));
  return origCancelAnimationFrame(id);
};

if(origRequestIdleCallback && origCancelIdleCallback) {
  globalThis.requestIdleCallback = (fn, options) => {
    if(pageClosed) return 0;
    let id;
    id = Number(origRequestIdleCallback((deadline) => {
      activeIdleCallbacks.delete(id);
      if(!pageClosed && typeof fn === 'function') {
        fn(deadline);
      }
    }, options));
    activeIdleCallbacks.add(id);
    return id;
  };

  globalThis.cancelIdleCallback = (id) => {
    activeIdleCallbacks.delete(Number(id));
    return origCancelIdleCallback(id);
  };
}

beforeEach(() => openPage());
afterEach(() => closePage());

// The page is the focused tab of the user; jsdom reports no focus.
document.hasFocus = () => true;

// A desktop browser has no touch handlers; jsdom declares them, and the app would treat it as a phone.
for(let target = window; target; target = Object.getPrototypeOf(target)) {
  Reflect.deleteProperty(target, 'ontouchstart');
}
if('ontouchstart' in window) {
  throw new Error('jsdom still declares touch support');
}

// In Chrome, inline `onclick="fn(this)"` resolves `fn` from `window` (the same object app scripts
// assign to); in Vitest's jsdom, `window` is `globalThis` while inline attributes execute against
// `jsdom.window`. Mirror runtime handlers registered on `window` just before dispatching clicks.
const nativeDispatchEvent = EventTarget.prototype.dispatchEvent;
EventTarget.prototype.dispatchEvent = function(event) {
  const onclick = event?.type === 'click' && this instanceof Element && this.getAttribute('onclick');
  const handler = onclick && /^([A-Za-z_$][\w$]*)\(/.exec(onclick)?.[1];
  if(handler && typeof globalThis[handler] === 'function' && globalThis.jsdom?.window) {
    globalThis.jsdom.window[handler] = globalThis[handler];
  }
  return nativeDispatchEvent.call(this, event);
};

// jsdom omits `Element.prototype.scrollIntoView`.
Element.prototype.scrollIntoView ??= () => {};
globalThis.jsdom.window.Element.prototype.scrollIntoView ??= () => {};
