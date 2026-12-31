import 'fake-indexeddb/auto';
import {Blob, File} from 'node:buffer';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {IntersectionObserverMock} from '../mocks/intersectionObserver';
import {ResizeObserverMock} from '../mocks/resizeObserver';
import {matchMedia} from '../fakes/matchMedia';
import {CacheStorage} from '../fakes/cacheStorage';
import {installCanvas} from '../fakes/canvas';
import {installImages} from '../fakes/images';
import {LockManager} from '../fakes/locks';

vi.stubGlobal('IntersectionObserver', IntersectionObserverMock);
vi.stubGlobal('ResizeObserver', ResizeObserverMock);
vi.stubGlobal('matchMedia', matchMedia);
vi.stubGlobal('caches', new CacheStorage());
// jsdom's blobs cannot be structured-cloned across the manager ports; Node's can, as a browser's.
vi.stubGlobal('Blob', Blob);
vi.stubGlobal('File', File);
installCanvas();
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
