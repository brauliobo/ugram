import '@helpers/peerIdPolyfill';
import { installNodeEnv } from './api/nodeEnv';
import { IntersectionObserverMock } from './mocks/intersectionObserver';
import { ResizeObserverMock } from './mocks/resizeObserver';
installNodeEnv();
vi.stubGlobal('IntersectionObserver', IntersectionObserverMock);
vi.stubGlobal('ResizeObserver', ResizeObserverMock);
