import {beforeEach, describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({
  click: vi.fn(),
  createBackdrop: vi.fn(() => document.createElement('div')),
  simulateClick: vi.fn(),
  wrapSticker: vi.fn(async() => ({render: vi.fn()}))
}));

vi.mock('@components/button', () => ({default: (className) => {
  const button = document.createElement('button');
  button.className = className;
  return button;
}}));
vi.mock('@components/icon', () => ({default: icon => document.createTextNode(icon)}));
vi.mock('@components/peerTitle', () => ({default: class {
  constructor({peerId}) {
    this.element = document.createElement('span');
    this.element.textContent = `peer-${peerId}`;
  }
}}));
vi.mock('@components/sparkles', () => ({Sparkles: () => document.createElement('span')}));
vi.mock('@components/stargifts/stargiftBackdropNative', () => ({createStarGiftBackdrop: mocks.createBackdrop}));
vi.mock('@components/wrappers/sticker', () => ({default: mocks.wrapSticker}));
vi.mock('@components/vueTabs/sessionAvatarController', () => ({
  createSessionAvatarController: () => ({
    dispose: vi.fn(),
    getSnapshot: () => ({initials: 'A', label: 'Avatar', loading: false}),
    imageFailed: vi.fn(),
    refresh: vi.fn(async() => {}),
    subscribe: () => vi.fn()
  })
}));
vi.mock('@helpers/dom/clickEvent', () => ({simulateClickEvent: mocks.simulateClick}));
vi.mock('@lib/langPack', () => ({i18n: (key, args = []) => {
  const element = document.createElement('span');
  element.append(key, ...args);
  return element;
}}));
vi.mock('@lib/richTextProcessor/wrapRichText', () => ({default: text => document.createTextNode(text)}));

import {createStarGiftBubble, createUniqueStarGiftWebPageBox} from './starGiftNative';

function middleware() {
  const cleanups = [];
  const value = () => true;
  value.create = () => ({clean: vi.fn(), destroy: vi.fn(), get: () => value});
  value.onClean = cleanup => cleanups.push(cleanup);
  value.clean = () => cleanups.splice(0).forEach(cleanup => cleanup());
  return value;
}

function gift(unique = false) {
  return {
    collectibleAttributes: unique ? {
      backdrop: {center_color: 0, edge_color: 0, name: 'Backdrop'},
      model: {document: {id: 2}, name: 'Model'},
      pattern: {document: {id: 3}, name: 'Pattern'}
    } : undefined,
    isIncoming: true,
    isUpgraded: unique,
    raw: unique ? {_: 'starGiftUnique', availability_total: 100} : {_: 'starGift'},
    sticker: {id: 1}
  };
}

describe('native star gift bubbles', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders unique gift attributes and preserves the view action', () => {
    const lifecycle = middleware();
    const element = createStarGiftBubble({
      fromId: 4,
      gift: gift(true),
      middleware: lifecycle,
      onViewClick: mocks.click,
      wrapStickerOptions: {}
    });

    expect(element.textContent).toContain('Model');
    expect(element.textContent).toContain('Backdrop');
    expect(element.textContent).toContain('Pattern');
    element.querySelector('button').click();
    expect(mocks.click).toHaveBeenCalledOnce();
    lifecycle.clean();
    element.querySelector('button').click();
    expect(mocks.click).toHaveBeenCalledOnce();
  });

  it('renders collectible webpage media and forwards its quote click', () => {
    const lifecycle = middleware();
    const element = createUniqueStarGiftWebPageBox({gift: gift(true), middleware: lifecycle, wrapStickerOptions: {}});
    const quote = document.createElement('div');
    quote.className = 'webpage-quote';
    quote.append(element);
    element.click();

    expect(mocks.createBackdrop).toHaveBeenCalledOnce();
    expect(mocks.wrapSticker).toHaveBeenCalledOnce();
    expect(mocks.simulateClick).toHaveBeenCalledWith(quote);
  });
});
