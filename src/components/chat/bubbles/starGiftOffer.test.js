import {beforeEach, describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({
  confirmation: vi.fn(),
  createBackdrop: vi.fn(() => document.createElement('div')),
  now: 100,
  openTransfer: vi.fn(),
  resolveOffer: vi.fn(),
  wrapSticker: vi.fn(() => Promise.resolve({render: 'player'}))
}));

vi.mock('@components/confirmationPopup', () => ({default: mocks.confirmation}));
vi.mock('@components/icon', () => ({
  default: icon => document.createTextNode(icon)
}));
vi.mock('@components/stargifts/stargiftBackdropNative', () => ({
  createStarGiftBackdrop: mocks.createBackdrop
}));
vi.mock('@components/popups/transferStarGift', () => ({
  transferStarGiftConfirmationPopup: mocks.openTransfer
}));
vi.mock('@components/wrappers/sticker', () => ({default: mocks.wrapSticker}));
vi.mock('@components/wrappers/wrapDuration', () => ({
  wrapFormattedDuration: () => document.createTextNode('one minute')
}));
vi.mock('@components/wrappers/peerTitle', () => ({
  default: () => Promise.resolve(document.createTextNode('Alice'))
}));
vi.mock('@helpers/formatDuration', () => ({
  default: () => [{duration: 1, type: 0}],
  DurationType: {Minutes: 1}
}));
vi.mock('@helpers/liteMode', () => ({default: {isAvailable: () => true}}));
vi.mock('@helpers/tsNow', () => ({default: () => mocks.now}));
vi.mock('@lib/langPack', () => ({
  i18n: (key, args = []) => {
    const element = document.createElement('span');
    element.append(key, ...args);
    return element;
  }
}));
vi.mock('@backend', () => ({
  default: {payments: {resolveGiftOffer: mocks.resolveOffer}}
}));
vi.mock('@lib/rootScope', () => ({
  default: {managers: {appGiftsManager: {resolveGiftOffer: mocks.resolveOffer}}}
}));

import {
  createStarGiftOfferBubble,
  createStarGiftOfferReplyMarkup,
  showStarGiftOfferButtons
} from './starGiftOffer';

function createMiddleware() {
  const cleanups = [];
  const middleware = () => true;
  middleware.onClean = callback => cleanups.push(callback);
  return {
    clean: () => cleanups.splice(0).forEach(callback => callback()),
    middleware
  };
}

const gift = {
  collectibleAttributes: {
    backdrop: {},
    model: {document: {id: 1}},
    pattern: {document: {id: 2}}
  }
};

describe('native star-gift offer bubble', () => {
  beforeEach(() => {
    mocks.now = 100;
    vi.clearAllMocks();
  });

  it('renders pending status and opens gift details without a framework root', () => {
    const {clean, middleware} = createMiddleware();
    const onOpen = vi.fn();
    const action = {expires_at: 200, pFlags: {}};
    const bubble = createStarGiftOfferBubble({
      action,
      gift,
      middleware,
      modifyBubble: callback => callback(),
      onOpen,
      title: document.createTextNode('Gift offer')
    });

    expect(bubble.textContent).toContain('Gift offer');
    expect(bubble.textContent).toContain('StarGiftOffer.ExpiresIn');
    expect(showStarGiftOfferButtons(action)).toBe(true);
    bubble.click();
    expect(onOpen).toHaveBeenCalledWith(gift);
    clean();
    bubble.click();
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('keeps reject and accept flows explicit and multi-step', async() => {
    const {middleware} = createMiddleware();
    mocks.confirmation.mockResolvedValueOnce(undefined);
    const message = {action: {}, id: 42, peerId: 7};
    const markup = createStarGiftOfferReplyMarkup({gift, message, middleware});
    const [reject, accept] = markup.querySelectorAll('button');

    reject.click();
    await vi.waitFor(() => expect(mocks.resolveOffer).toHaveBeenCalledWith(42, 'reject'));
    accept.click();
    expect(mocks.openTransfer).toHaveBeenCalledOnce();
    const {handleSubmit} = mocks.openTransfer.mock.calls[0][0];
    await handleSubmit();
    expect(mocks.resolveOffer).toHaveBeenLastCalledWith(42, 'accept');
  });

  it('hides actions for accepted, declined, and expired offers', () => {
    expect(showStarGiftOfferButtons({expires_at: 200, pFlags: {accepted: true}})).toBe(false);
    expect(showStarGiftOfferButtons({expires_at: 200, pFlags: {declined: true}})).toBe(false);
    expect(showStarGiftOfferButtons({expires_at: 100, pFlags: {}})).toBe(false);
  });
});
