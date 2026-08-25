import {describe, expect, it, vi} from 'vitest';
import EmoticonsDropdownController from '@components/emoticonsDropdown/emoticonsDropdownController';

function createController(callbacks = {}) {
  const controller = new EmoticonsDropdownController();
  controller.setCallbacks(callbacks);
  controller.configureTabs({
    emojiTabId: 0,
    gifsTabId: 2,
    stickersTabId: 1,
    tabsCount: 3
  });
  controller.setRights({send_gifs: true, send_stickers: true});
  return controller;
}

describe('EmoticonsDropdownController', () => {
  it('keeps one selected tab, preserves it across lifecycle changes, and scrolls on reselect', async() => {
    const onReselect = vi.fn();
    const onSelect = vi.fn();
    const controller = createController({onReselect, onSelect});

    expect(controller.requestTab(1)).toBe(true);
    expect(controller.requestTab(1)).toBe(false);
    await controller.beginOpen();
    controller.finishOpen();
    controller.beginClose();
    controller.finishClose();

    expect(controller.getSnapshot()).toMatchObject({activeTabId: 1, lifecycle: 'closed'});
    expect(onSelect).toHaveBeenCalledOnce();
    expect(onReselect).toHaveBeenCalledWith(1);
  });

  it('blocks denied sticker and GIF tabs and reconciles an active restricted tab to emoji', async() => {
    const onDenied = vi.fn();
    const onSelect = vi.fn();
    const controller = createController({onDenied, onSelect});

    controller.setRights({send_gifs: false, send_stickers: false});
    expect(controller.requestTab(1)).toBe(false);
    expect(controller.requestTab(2)).toBe(false);
    expect(onDenied.mock.calls.map(([action]) => action)).toEqual(['send_stickers', 'send_gifs']);

    controller.setRights({send_gifs: true, send_stickers: true});
    controller.requestTab(1);
    await controller.refreshRights((action) => action === 'send_stickers');
    expect(controller.getSnapshot().activeTabId).toBe(0);
    expect(onSelect).toHaveBeenLastCalledWith(0, false);
  });

  it('routes search, delete, peer, and lifecycle work through neutral callbacks', async() => {
    const calls = [];
    const controller = createController({
      onClose: () => calls.push('close'),
      onClosed: () => calls.push('closed'),
      onDelete: () => calls.push('delete'),
      onOpen: () => calls.push('open'),
      onOpenAfterLayout: () => calls.push('layout'),
      onOpened: () => calls.push('opened'),
      onPeerChanged: () => calls.push('peer-changed'),
      onPeerChanging: () => calls.push('peer-changing'),
      onSearch: () => calls.push('search')
    });

    controller.search();
    controller.deleteBackward(new Event('click'));
    controller.peerChanging();
    controller.peerChanged();
    await controller.beginOpen();
    controller.afterOpenLayout();
    controller.finishOpen();
    controller.beginClose();
    controller.finishClose();

    expect(calls).toEqual([
      'search', 'delete', 'peer-changing', 'peer-changed',
      'open', 'layout', 'opened', 'close', 'closed'
    ]);
  });
});
