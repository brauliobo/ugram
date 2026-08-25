import {describe, expect, it, vi} from 'vitest';
import {
  AppAdminRecentActionsTab,
  AppEditContactTab,
  createChatTopbarNavigation
} from '@components/vueTabs/chatTopbarNavigation';

function createHarness(overrides = {}) {
  const opened = [];
  const sidebar = {
    createTab: vi.fn((constructor) => ({
      open: vi.fn((payload) => opened.push({constructor, payload}))
    })),
    isTabExists: vi.fn(() => false),
    toggleSidebar: vi.fn()
  };
  const chat = {
    isBroadcast: true,
    peerId: {toChatId: () => 42},
    popIfMoreThanOne: vi.fn(() => false),
    setPeer: vi.fn(() => Promise.resolve())
  };
  const settings = {set: vi.fn()};
  const wait = vi.fn(() => Promise.resolve());
  const navigation = createChatTopbarNavigation({
    chat,
    sidebar,
    settings,
    isAnimationAvailable: () => true,
    wait,
    ...overrides
  });
  return {chat, navigation, opened, settings, sidebar, wait};
}

describe('chat topbar native navigation', () => {
  it('opens recent actions with the exact payload on repeated actions', async() => {
    const harness = createHarness();
    await harness.navigation.openAdminRecentActions();
    await harness.navigation.openAdminRecentActions();

    expect(harness.chat.setPeer).toHaveBeenCalledTimes(2);
    expect(harness.chat.setPeer).toHaveBeenCalledWith({peerId: harness.chat.peerId});
    expect(harness.settings.set).toHaveBeenCalledTimes(2);
    expect(harness.settings.set).toHaveBeenCalledWith('logsDiffView', true);
    expect(harness.sidebar.toggleSidebar).toHaveBeenCalledWith(true, true);
    expect(harness.wait).toHaveBeenCalledWith(100);
    expect(harness.opened).toEqual([
      {constructor: AppAdminRecentActionsTab, payload: {channelId: 42, isBroadcast: true}},
      {constructor: AppAdminRecentActionsTab, payload: {channelId: 42, isBroadcast: true}}
    ]);
  });

  it('does not reopen an existing edit-contact tab', () => {
    const harness = createHarness();
    harness.sidebar.isTabExists.mockReturnValue(true);
    expect(harness.navigation.openEditContact()).toBe(false);
    expect(harness.sidebar.createTab).not.toHaveBeenCalled();
    expect(harness.sidebar.toggleSidebar).not.toHaveBeenCalled();
  });

  it('opens edit contact once when absent', () => {
    const harness = createHarness();
    expect(harness.navigation.openEditContact()).toBe(true);
    expect(harness.opened).toEqual([
      {constructor: AppEditContactTab, payload: harness.chat.peerId}
    ]);
    expect(harness.sidebar.toggleSidebar).toHaveBeenCalledWith(true);
  });
});
