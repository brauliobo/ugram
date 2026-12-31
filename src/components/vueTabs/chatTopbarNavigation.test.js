import {beforeEach, describe, expect, it, vi} from 'vitest';

const {openUserPermissionsTab, pause, toastNew} = vi.hoisted(() => ({
  openUserPermissionsTab: vi.fn(),
  pause: vi.fn(() => Promise.resolve()),
  toastNew: vi.fn()
}));

vi.mock('@components/vueTabs/userPermissionsNavigation', () => ({openUserPermissionsTab}));
vi.mock('@helpers/schedulers/pause', () => ({default: pause}));
vi.mock('@components/toast', () => ({toastNew}));

import {
  AppAdminRecentActionsTab,
  AppEditContactTab,
  createChatTopbarNavigation,
  openParticipantPermissions
} from '@components/vueTabs/chatTopbarNavigation';
import {mockBackend} from '@/tests/helpers/mockBackend';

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
  beforeEach(() => {
    vi.clearAllMocks();
  });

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

  it('opens participant permissions and preserves the post-navigation pause', async() => {
    const participant = {_: 'channelParticipantAdmin', user_id: 7};
    const owner = {
      managers: ((__m) => { mockBackend({profile: {...__m.appProfileManager}}); return __m; })({
        appProfileManager: {
          getParticipant: vi.fn(() => Promise.resolve(participant))
        }
      }),
      slider: {}
    };

    await openParticipantPermissions(owner, 42, 7);

    expect(owner.managers.appProfileManager.getParticipant).toHaveBeenCalledWith(42, 7);
    expect(openUserPermissionsTab).toHaveBeenCalledWith(owner.slider, 42, participant, true);
    expect(pause).toHaveBeenCalledWith(200);
    expect(toastNew).not.toHaveBeenCalled();
  });

  it('keeps the missing-participant toast and skips permissions navigation', async() => {
    const owner = {
      managers: ((__m) => { mockBackend({profile: {...__m.appProfileManager}}); return __m; })({
        appProfileManager: {
          getParticipant: vi.fn(() => Promise.resolve())
        }
      }),
      slider: {}
    };

    await openParticipantPermissions(owner, 42, 7);

    expect(openUserPermissionsTab).not.toHaveBeenCalled();
    expect(pause).not.toHaveBeenCalled();
    expect(toastNew).toHaveBeenCalledWith({langPackKey: 'AdminRecentActions.UserNotMemberAnymore'});
  });
});
