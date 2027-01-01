import {describe, expect, it, vi} from 'vitest';

vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    addEventListener: () => {},
    getState: () => Promise.resolve({})
  }
}));

vi.mock('@components/translatableMessage', () => ({default: vi.fn()}));
vi.mock('@components/wrappers/messageActionTextNew', () => ({default: vi.fn()}));
vi.mock('@components/wrappers/messageActionTextNewUnsafe', () => ({wrapMessageGiveawayResults: vi.fn()}));
vi.mock('@components/wrappers/peerTitle', () => ({default: vi.fn()}));

import wrapMessageForReply from '@components/wrappers/messageForReply';

const managers = {
  appMessagesManager: {},
  rootScope: {getMyId: () => 0}
};

function renderFragmentToContainer(fragment) {
  const container = document.createElement('div');
  container.append(fragment);
  return container;
}

describe('wrapMessageForReply rich text formatting', () => {
  it('renders italic, bold, underline, strikethrough, and monospace formatting by default', async() => {
    const text = 'italic bold under strike code';
    const message = {
      _: 'message',
      pFlags: {},
      peerId: 123,
      fromId: 123,
      mid: 1,
      date: 1,
      message: text,
      entities: [
        {_: 'messageEntityItalic', offset: 0, length: 6},
        {_: 'messageEntityBold', offset: 7, length: 4},
        {_: 'messageEntityUnderline', offset: 12, length: 5},
        {_: 'messageEntityStrike', offset: 18, length: 6},
        {_: 'messageEntityCode', offset: 25, length: 4}
      ]
    };

    const container = renderFragmentToContainer(await wrapMessageForReply({message, managers}));

    expect(container.querySelector('em')?.textContent).toBe('italic');
    expect(container.querySelector('strong')?.textContent).toBe('bold');
    expect(container.querySelector('u')?.textContent).toBe('under');
    expect(container.querySelector('del')?.textContent).toBe('strike');
    expect(container.querySelector('code')?.textContent).toBe('code');
  });

  it('suppresses clickable links and linebreaks while keeping formatting', async() => {
    const text = 'Check https://example.com\nwith link and italic';
    const message = {
      _: 'message',
      pFlags: {},
      peerId: 123,
      fromId: 123,
      mid: 2,
      date: 1,
      message: text,
      entities: [
        {_: 'messageEntityUrl', offset: 6, length: 19},
        {_: 'messageEntityLinebreak', offset: 25, length: 1},
        {_: 'messageEntityTextUrl', offset: 31, length: 4, url: 'https://telegram.org'},
        {_: 'messageEntityItalic', offset: 40, length: 6}
      ]
    };

    const container = renderFragmentToContainer(await wrapMessageForReply({message, managers}));

    expect(container.querySelector('a')).toBeNull();
    expect(container.querySelector('br')).toBeNull();
    expect(container.querySelector('em')?.textContent).toBe('italic');
  });

  it('respects explicit noTextFormat: true when requested', async() => {
    const text = 'italic bold under code';
    const message = {
      _: 'message',
      pFlags: {},
      peerId: 123,
      fromId: 123,
      mid: 3,
      date: 1,
      message: text,
      entities: [
        {_: 'messageEntityItalic', offset: 0, length: 6},
        {_: 'messageEntityBold', offset: 7, length: 4},
        {_: 'messageEntityUnderline', offset: 12, length: 5},
        {_: 'messageEntityCode', offset: 18, length: 4}
      ]
    };

    const container = renderFragmentToContainer(await wrapMessageForReply({
      message,
      managers,
      noTextFormat: true
    }));

    expect(container.querySelector('em')).toBeNull();
    expect(container.querySelector('strong')).toBeNull();
    expect(container.querySelector('u')).toBeNull();
    expect(container.querySelector('code')).toBeNull();
    expect(container.textContent).toBe(text);
  });
});
