import {beforeEach, describe, expect, it, vi} from 'vitest';
import {mockBackend} from '@/tests/helpers/mockBackend';

const mocks = vi.hoisted(() => ({
  openInstantViewInAppBrowser: vi.fn(),
  wrapDocument: vi.fn(() => Promise.resolve(document.createElement('div'))),
  wrapPhoto: vi.fn(() => Promise.resolve()),
  wrapVideo: vi.fn(() => Promise.resolve())
}));
const {openInstantViewInAppBrowser, wrapDocument, wrapPhoto, wrapVideo} = mocks;

vi.mock('@components/browser', () => ({openInstantViewInAppBrowser}));
vi.mock('@lib/appImManager', () => ({default: {setInnerPeer: vi.fn()}}));
vi.mock('@components/peerTitle', () => ({
  default: class PeerTitle {
    element = document.createElement('span');
    update = vi.fn();
  }
}));
vi.mock('@components/telegramWebView', () => ({
  default: class TelegramWebView {
    iframe = document.createElement('iframe');
    addEventListener() {}
    destroy() {}
    onMount() {}
  }
}));
vi.mock('@components/wrappers/photo', () => ({default: wrapPhoto}));
vi.mock('@components/wrappers/video', () => ({default: wrapVideo}));
vi.mock('@components/wrappers/document', () => ({default: wrapDocument}));
vi.mock('@components/toast', () => ({toastNew: vi.fn()}));
vi.mock('@lib/langPack', () => ({
  default: {getIsRTL: () => false},
  i18n: key => document.createTextNode(key)
}));
vi.mock('@lib/richTextProcessor/wrapTelegramRichText', () => ({
  default: value => ({text: value?.text || '', entities: []})
}));
vi.mock('@lib/richTextProcessor/wrapRichText', () => ({
  default: (text) => {
    const fragment = document.createDocumentFragment();
    fragment.append(text);
    return fragment;
  }
}));

const {createRichMessageBubble} = await import('./richMessage');

function makeOptions(overrides = {}) {
  return {
    managers: ((__m) => { mockBackend({messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({
      appMessagesManager: {
        getRichMessage: vi.fn()
      }
    }),
    message: {mid: 7, peerId: 'peer'},
    middleware: {onDestroy: vi.fn()},
    page: {
      blocks: [],
      documents: [],
      pFlags: {},
      photos: [],
      url: ''
    },
    richMessage: {pFlags: {}},
    ...overrides
  };
}

describe('native rich-message bubble', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders semantic blocks and expands nested details', () => {
    const options = makeOptions();
    options.page.blocks = [{
      _: 'pageBlockTitle',
      text: {_: 'textPlain', text: 'Release notes'}
    }, {
      _: 'pageBlockDetails',
      pFlags: {},
      title: {_: 'textPlain', text: 'Details'},
      blocks: [{
        _: 'pageBlockParagraph',
        text: {_: 'textPlain', text: 'Native content'}
      }]
    }];

    const bubble = createRichMessageBubble(options);
    expect(bubble.querySelector('h1').textContent).toBe('Release notes');
    expect(bubble.querySelector('p').textContent).toBe('Native content');

    const details = bubble.querySelector('button');
    expect(details.getAttribute('aria-expanded')).toBe('false');
    details.click();
    expect(details.getAttribute('aria-expanded')).toBe('true');
  });

  it('renders photo and video blocks through native media wrappers', () => {
    const photo = {id: 10, sizes: [{w: 640, h: 480}]};
    const video = {id: 20, w: 1280, h: 720};
    const options = makeOptions();
    options.page.photos = [photo];
    options.page.documents = [video];
    options.page.blocks = [{_: 'pageBlockPhoto', photo_id: 10}, {_: 'pageBlockVideo', video_id: 20}];

    createRichMessageBubble(options);

    expect(wrapPhoto).toHaveBeenCalledWith(expect.objectContaining({photo}));
    expect(wrapVideo).toHaveBeenCalledWith(expect.objectContaining({doc: video}));
  });

  it('retries a failed full-message load and opens the successful page', async() => {
    const full = {_: 'richMessage', blocks: [], documents: [], photos: [], pFlags: {}};
    const options = makeOptions({richMessage: {pFlags: {part: true}}});
    options.managers.appMessagesManager.getRichMessage
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(full);

    const bubble = createRichMessageBubble(options);
    const more = [...bubble.querySelectorAll('button')].find(button => button.textContent === 'Chat.Message.Ad.ReadMore');
    more.click();
    await vi.waitFor(() => expect(more.disabled).toBe(false));
    more.click();
    await vi.waitFor(() => expect(openInstantViewInAppBrowser).toHaveBeenCalledOnce());

    expect(options.managers.appMessagesManager.getRichMessage).toHaveBeenCalledTimes(2);
    expect(openInstantViewInAppBrowser).toHaveBeenCalledWith(expect.objectContaining({
      cachedPage: expect.objectContaining({blocks: []}),
      webPageId: 7
    }));
  });
});
