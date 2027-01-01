import 'fake-indexeddb/auto';
import {Blob, File} from 'node:buffer';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {IntersectionObserver} from '../fakes/intersectionObserver';
import {ResizeObserverMock} from '../mocks/resizeObserver';
import {matchMedia} from '../fakes/matchMedia';
import {CacheStorage} from '../fakes/cacheStorage';
import {installCanvas} from '../fakes/canvas';
import {installContentEditable} from '../fakes/contentEditable';
import {FileReader} from '../fakes/fileReader';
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
installCanvas();
installContentEditable();
installImages();
Object.defineProperty(navigator, 'locks', {configurable: true, value: new LockManager()});

const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
document.body.innerHTML = /<body[^>]*>([\s\S]*)<\/body>/.exec(html)[1].replace(/<script[\s\S]*?<\/script>/g, '');

// Node has its own unusable `localStorage` global; the app must get jsdom's.
for(const name of ['localStorage', 'sessionStorage']) {
  Object.defineProperty(globalThis, name, {configurable: true, value: globalThis.jsdom.window[name]});
}

// Browsers number their timers; Node returns objects, which cannot cross the manager ports.
for(const name of ['setTimeout', 'setInterval']) {
  const schedule = globalThis[name];
  globalThis[name] = (...args) => Number(schedule(...args));
}

// The page is the focused tab of the user; jsdom reports no focus.
document.hasFocus = () => true;

// A desktop browser has no touch handlers; jsdom declares them, and the app would treat it as a phone.
for(let target = window; target; target = Object.getPrototypeOf(target)) {
  delete target.ontouchstart;
}
if('ontouchstart' in window) {
  throw new Error('jsdom still declares touch support');
}
