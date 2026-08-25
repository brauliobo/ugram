import {describe, expect, it, vi} from 'vitest';
import {createValueController} from '@components/chat/bubbleStateControllers';

const {disposeRipple} = vi.hoisted(() => ({disposeRipple: vi.fn()}));
vi.mock('@components/ripple', () => ({
  default: vi.fn(() => ({dispose: disposeRipple}))
}));

import WebPageBox from './webPage';

describe('native message webpage cards', () => {
  it('renders static card content and media in the legacy DOM contract', () => {
    const media = document.createElement('img');
    const box = WebPageBox({
      clickable: true,
      footer: {content: 'Open', link: true},
      media: {content: media, position: 'top', photoSize: 'square'},
      name: {content: 'Telegram'},
      text: 'Description',
      title: 'Title'
    });

    expect(box.tagName).toBe('A');
    expect(box.classList.contains('has-square-photo')).toBe(true);
    expect(box.querySelector('.webpage-preview')).toBe(media);
    expect(box.querySelector('.webpage-content').textContent).toContain('TelegramTitleDescriptionOpen');
  });

  it('updates fact-check text and releases subscriptions with bubble middleware', () => {
    const controller = createValueController();
    const destroyCallbacks = [];
    const box = WebPageBox({
      middleware: {onDestroy: callback => destroyCallbacks.push(callback)},
      name: {content: 'Fact check'},
      renderText: value => value || 'Loading',
      textController: controller.accessor
    });

    expect(box.querySelector('.webpage-text').textContent).toBe('Loading');
    controller.set('Verified text');
    expect(box.querySelector('.webpage-text').textContent).toBe('Verified text');

    destroyCallbacks.forEach(callback => callback());
    controller.set('Late update');
    expect(box.querySelector('.webpage-text').textContent).toBe('Verified text');
  });

  it('disposes clickable ripple behavior with middleware', () => {
    const destroyCallbacks = [];
    WebPageBox({
      clickable: true,
      middleware: {onDestroy: callback => destroyCallbacks.push(callback)}
    });

    destroyCallbacks.forEach(callback => callback());
    expect(disposeRipple).toHaveBeenCalledOnce();
  });
});
