import '@helpers/peerIdPolyfill';
import {installNodeEnv} from './api/nodeEnv';
import {installAnimations} from './fakes/animations';
import {IntersectionObserver} from './fakes/intersectionObserver';
import {ResizeObserverMock} from './mocks/resizeObserver';
installNodeEnv();
installAnimations();
vi.stubGlobal('IntersectionObserver', IntersectionObserver);
vi.stubGlobal('ResizeObserver', ResizeObserverMock);

const [{registerProvider}, {createTelegramProvider}] = await Promise.all([
  import('@backend'),
  import('@/backends/telegram/index')
]);
registerProvider(createTelegramProvider(), {activate: true});

const [{pageHost}, {default: createHostOperations}, {default: rootScope}] = await Promise.all([
  import('@/host/page'),
  import('@/backends/telegram/hostOperations'),
  import('@lib/rootScope')
]);
pageHost.startRemote(createHostOperations(rootScope), rootScope);
