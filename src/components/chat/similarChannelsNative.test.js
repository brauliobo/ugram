import {beforeEach, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({
  cleanups: [],
  onReady: vi.fn()
}));

vi.mock('@lib/langPack', () => ({i18n: (key) => {
  const element = document.createElement('span');
  element.textContent = key;
  return element;
}}));
vi.mock('@components/peerTitle', () => ({default: class {
  constructor() {
    this.element = document.createElement('span');
  }
  async update({peerId}) {
    this.element.textContent = `peer-${peerId}`;
  }
}}));
vi.mock('@components/icon', () => ({default: icon => document.createTextNode(icon)}));
vi.mock('@helpers/number/formatNumber', () => ({default: value => String(value)}));
vi.mock('@helpers/computeLockColor', () => ({default: () => 'data:image/png;base64,color'}));
vi.mock('@helpers/dom/clickEvent', () => ({attachClickEvent: () => vi.fn()}));
vi.mock('@helpers/dom/cancelEvent', () => ({default: vi.fn()}));
vi.mock('@helpers/dom/findUpClassName', () => ({default: vi.fn()}));
vi.mock('@helpers/dom/anchorCallback', () => ({default: callback => {
  const element = document.createElement('a');
  element.onclick = callback;
  return element;
}}));
vi.mock('@lib/apiManagerProxy', () => ({default: {
  getPeer: () => ({_: 'channel', participants_count: 42}),
  isPremiumFeaturesHidden: () => false
}}));
vi.mock('@components/chat/bubbles/sessionAvatarElement', () => ({
  createSessionAvatarElement: () => ({
    destroy: vi.fn(),
    element: document.createElement('span'),
    refresh: vi.fn(async() => {})
  })
}));
vi.mock('@lib/rootScope', () => ({default: {
  addEventListener: vi.fn(),
  managers: {acknowledged: {
    apiManager: {getLimit: (_key, premium) => ({cached: true, result: Promise.resolve(premium ? 10 : 3)})},
    appChatsManager: {getChannelRecommendations: () => ({
      cached: true,
      result: Promise.resolve({chats: [{id: {toPeerId: () => 101}}], count: 1})
    })}
  }},
  premium: false,
  removeEventListener: vi.fn()
}}));

import {createSimilarChannels} from './similarChannelsNative';

function middleware() {
  const value = () => true;
  value.onClean = cleanup => mocks.cleanups.push(cleanup);
  return value;
}

beforeEach(() => {
  mocks.cleanups.length = 0;
  mocks.onReady.mockClear();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({drawImage: vi.fn()});
});

it('renders acknowledged channel recommendations into the native scroller', async() => {
  const element = createSimilarChannels({
    chatId: 7,
    middleware: middleware(),
    onReady: mocks.onReady
  });

  await vi.waitFor(() => expect(mocks.onReady).toHaveBeenCalledOnce());
  expect(element.querySelector('.similar-channels-channel')).not.toBeNull();
  expect(element.querySelector('.similar-channels-channel-name').textContent).toBe('peer-101');
  mocks.cleanups.splice(0).forEach(cleanup => cleanup());
});
