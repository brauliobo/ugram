import {describe, expect, it, vi} from 'vitest';

vi.mock('@lib/lottie/lottieLoader', () => ({
  default: {loadAnimationAsAsset: vi.fn()}
}));
vi.mock('@components/wrappers/sticker', () => ({
  default: vi.fn()
}));
vi.mock('@components/avatarNew', () => ({
  avatarNew: () => ({element: document.createElement('div')})
}));
vi.mock('@components/wrappers/getCommunityServiceMessageKey', () => ({
  getCommunityServiceTitle: community => community?.title
}));
vi.mock('@components/wrappers/messageActionTextNew', () => ({
  default: ({message}) => Promise.resolve(document.createTextNode(message.text))
}));
const birthdayMocks = vi.hoisted(() => ({show: vi.fn()}));
vi.mock('@components/popups/birthday', () => ({
  default: birthdayMocks.show,
  saveMyBirthday: vi.fn()
}));

import {createPremiumGiftBubble} from './premiumGiftNative';
import {createCommunityChangedServiceBubble} from './communityChangedNative';
import {createSuggestBirthdayBubble} from './suggestBirthdayNative';
import {
  createNoForwardsRequestContent,
  createNoForwardsRequestReplyMarkup
} from './noForwardsRequestNative';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createMiddleware() {
  const cleanups = [];
  const middleware = () => true;
  middleware.onClean = callback => cleanups.push(callback);
  return {
    middleware,
    clean: () => cleanups.splice(0).forEach(callback => callback())
  };
}

describe('native service bubbles', () => {
  it('renders premium gift text and cleans its action', () => {
    const {clean, middleware} = createMiddleware();
    const onClick = vi.fn();
    const bubble = createPremiumGiftBubble({
      buttonCallback: onClick,
      buttonText: 'View',
      middleware,
      subtitle: 'Three months',
      title: 'Telegram Premium'
    });

    expect(bubble.textContent).toContain('Telegram Premium');
    expect(bubble.textContent).toContain('Three months');
    bubble.querySelector('button').click();
    expect(onClick).toHaveBeenCalledOnce();
    clean();
    bubble.querySelector('button').click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('renders the no-forwards explanation without a framework root', () => {
    const content = createNoForwardsRequestContent(document.createTextNode('Alice'));
    const host = document.createElement('div');
    host.append(content);

    expect(host.querySelector('.empty-bubble-placeholder-title')).not.toBeNull();
    expect(host.querySelectorAll('.empty-bubble-placeholder-list-item')).toHaveLength(3);
  });

  it('keeps no-forwards accept and reject actions explicit', () => {
    const toggleNoForwards = vi.fn();
    const {clean, middleware} = createMiddleware();
    const markup = createNoForwardsRequestReplyMarkup({
      chat: {managers: ((__m) => { mockBackend({profile: {...__m.appProfileManager}}); return __m; })({appProfileManager: {toggleNoForwards}})},
      message: {mid: 42, peerId: 7},
      middleware
    });
    const buttons = markup.querySelectorAll('button');

    buttons[0].click();
    buttons[1].click();
    expect(toggleNoForwards.mock.calls).toEqual([[7, true, 42], [7, false, 42]]);
    clean();
    buttons[0].click();
    expect(toggleNoForwards).toHaveBeenCalledTimes(2);
  });

  it('updates community service cards from the neutral community accessor', async() => {
    const listeners = new Set();
    const id = {toPeerId: () => -11};
    let community = {id, title: 'Health'};
    const communityAccessor = () => community;
    communityAccessor.subscribe = listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    };
    const {clean, middleware} = createMiddleware();
    const serviceContainer = document.createElement('div');

    createCommunityChangedServiceBubble({
      communityAccessor,
      communityId: 11,
      initialCommunity: community,
      initialText: document.createTextNode('Initial'),
      message: {text: 'Joined Health'},
      middleware,
      onViewClick: vi.fn(),
      serviceContainer,
      wrapOptions: {}
    });
    await vi.waitFor(() => expect(serviceContainer.textContent).toContain('Joined Health'));
    expect(serviceContainer.classList.contains('bubble-community-changed')).toBe(true);

    community = {id, title: 'Science'};
    listeners.forEach(listener => listener());
    await vi.waitFor(() => expect(serviceContainer.querySelector('button')).not.toBeNull());
    clean();
    expect(listeners).toHaveLength(0);
    expect(serviceContainer.classList.contains('bubble-community-changed')).toBe(false);
  });

  it('renders birthday details and opens the suggestion action', () => {
    const {clean, middleware} = createMiddleware();
    const bubble = createSuggestBirthdayBubble({
      birthday: {day: 12, month: 2, year: 1986},
      middleware,
      outgoing: false,
      title: document.createTextNode('Birthday suggestion')
    });
    document.body.append(bubble);

    expect(bubble.textContent).toContain('12');
    expect(bubble.textContent).toContain('1986');
    bubble.querySelector('button').click();
    expect(birthdayMocks.show).toHaveBeenCalledOnce();
    clean();
  });
});
