import {describe, expect, it, vi} from 'vitest';
import {
  AppGroupStickersTab,
  openGroupStickersTab
} from '@components/vueTabs/groupStickersNavigation';

function createSidebar(history = []) {
  const open = vi.fn();
  return {
    open,
    sidebar: {
      createTab: vi.fn(() => ({open})),
      getHistory: vi.fn(() => history),
      toggleSidebar: vi.fn()
    }
  };
}

describe('group stickers navigation', () => {
  it('reopens the sidebar without stacking the active matching tab', () => {
    const current = Object.create(AppGroupStickersTab.prototype);
    current.payload = {chatId: 42, isEmoji: true};
    const {open, sidebar} = createSidebar([current]);

    openGroupStickersTab(sidebar, 42, true);

    expect(sidebar.createTab).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    expect(sidebar.toggleSidebar).toHaveBeenCalledOnce();
    expect(sidebar.toggleSidebar).toHaveBeenCalledWith(true);
  });

  it('opens the native tab with the complete stickers payload', () => {
    const {open, sidebar} = createSidebar();

    openGroupStickersTab(sidebar, 42, false);

    expect(sidebar.createTab).toHaveBeenCalledWith(AppGroupStickersTab);
    expect(open).toHaveBeenCalledWith({chatId: 42, isEmoji: false});
    expect(sidebar.toggleSidebar).toHaveBeenCalledWith(true);
  });

  it('opens the other pack variant instead of reusing the wrong active tab', () => {
    const current = Object.create(AppGroupStickersTab.prototype);
    current.payload = {chatId: 42, isEmoji: true};
    const {open, sidebar} = createSidebar([current]);

    openGroupStickersTab(sidebar, 42, false);

    expect(sidebar.createTab).toHaveBeenCalledWith(AppGroupStickersTab);
    expect(open).toHaveBeenCalledWith({chatId: 42, isEmoji: false});
    expect(sidebar.toggleSidebar).toHaveBeenCalledWith(true);
  });

  it('opens a new tab when the active tab belongs to another chat', () => {
    const current = Object.create(AppGroupStickersTab.prototype);
    current.payload = {chatId: 41, isEmoji: false};
    const {open, sidebar} = createSidebar([current]);

    openGroupStickersTab(sidebar, 42, false);

    expect(sidebar.createTab).toHaveBeenCalledWith(AppGroupStickersTab);
    expect(open).toHaveBeenCalledWith({chatId: 42, isEmoji: false});
  });
});
