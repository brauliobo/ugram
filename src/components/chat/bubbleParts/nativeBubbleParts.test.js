import {beforeEach, describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({
  getMessageThreadId: vi.fn(() => 77),
  rippleDispose: vi.fn()
}));

vi.mock('@components/wrappers/keyboardButton', () => ({default: vi.fn()}));
vi.mock('@components/ripple', () => ({
  default: () => ({dispose: mocks.rippleDispose, element: document.createElement('span')})
}));
vi.mock('@components/icon', () => ({
  default: (icon, className) => {
    const element = document.createElement('i');
    element.className = className || '';
    element.dataset.icon = icon;
    return element;
  }
}));
vi.mock('@lib/langPack', () => ({
  i18n: (key) => {
    const element = document.createElement('span');
    element.textContent = key;
    return element;
  }
}));
vi.mock('@appManagers/utils/messages/getMessageThreadId', () => ({default: mocks.getMessageThreadId}));

import ReplyMarkupLayout from './replyMarkupLayout';
import BotforumNewTopic from './botforumNewTopic';
import ContinueLastTopicReplyMarkupContent from './continueLastTopicReplyMarkup/content';

describe('native bubble parts', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lays out reply buttons and applies corners to the final row', () => {
    const first = ReplyMarkupLayout.Button({children: 'First'});
    const second = ReplyMarkupLayout.Button({children: 'Second'});
    const last = ReplyMarkupLayout.Button({children: 'Last'});
    const layout = ReplyMarkupLayout({children: [
      ReplyMarkupLayout.Row({children: first}),
      ReplyMarkupLayout.Row({children: [second, last]})
    ]});

    expect(first.classList.contains('is-first')).toBe(false);
    expect(second.classList.contains('is-first')).toBe(true);
    expect(last.classList.contains('is-last')).toBe(true);
    last.dispose();
    expect(mocks.rippleDispose).toHaveBeenCalledOnce();
  });

  it('shows the continue-topic action only when its owner marks it visible', () => {
    const setPeer = vi.fn();
    const bubble = document.createElement('div');
    const content = new ContinueLastTopicReplyMarkupContent();
    content.feedProps({
      bubble,
      chat: {appImManager: {setPeer}, isBotforum: true, peerId: 10},
      message: {mid: 1},
      visible: false
    });
    expect(content.childElementCount).toBe(0);
    expect(bubble.classList.contains('with-reply-markup')).toBe(false);

    content.feedProps({visible: true});
    expect(bubble.classList.contains('with-reply-markup')).toBe(true);
    content.querySelector('button').click();
    expect(setPeer).toHaveBeenCalledWith({peerId: 10, threadId: 77});
  });

  it('renders the bot-forum new-topic affordance without a component runtime', () => {
    const element = new BotforumNewTopic();
    expect(element.textContent).toContain('NewTopic');
    expect(element.textContent).toContain('CreateNewTopicDescription');
    expect(element.querySelector('[data-icon="add_chat"]')).not.toBeNull();
  });
});
