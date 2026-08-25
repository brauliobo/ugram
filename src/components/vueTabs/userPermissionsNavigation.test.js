import '@helpers/peerIdPolyfill';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it, vi} from 'vitest';
import {
  AppUserPermissionsTab,
  getUserPermissionsTitle,
  openCommunityUserPermissionsTab,
  openUserPermissionsTab
} from '@components/vueTabs/userPermissionsNavigation';

function createSliderHarness() {
  const open = vi.fn();
  const slider = {
    createTab: vi.fn(() => ({open}))
  };
  return {open, slider};
}

describe('user permissions navigation', () => {
  it('opens chat permissions with the exact participant payload and option overrides', () => {
    const {open, slider} = createSliderHarness();
    const participant = {
      _: 'channelParticipant',
      date: 1,
      user_id: 42
    };
    const addingBot = {existingAdmin: false};

    openUserPermissionsTab(slider, 10, participant, true, {
      addingBot,
      editingAdmin: false
    });

    expect(slider.createTab).toHaveBeenCalledWith(AppUserPermissionsTab);
    expect(open).toHaveBeenCalledWith({
      participant,
      chatId: 10,
      userId: 42,
      editingAdmin: false,
      addingBot
    });
  });

  it('opens community permissions with the exact update callback payload', () => {
    const {open, slider} = createSliderHarness();
    const participant = {_: 'channelParticipantAdmin', user_id: 42};
    const onUpdated = vi.fn();

    openCommunityUserPermissionsTab(slider, 11, 42, participant, onUpdated);

    expect(slider.createTab).toHaveBeenCalledWith(AppUserPermissionsTab);
    expect(open).toHaveBeenCalledWith({
      communityId: 11,
      participantId: 42,
      participant,
      editingAdmin: true,
      onUpdated
    });
  });

  it('preserves every title branch', () => {
    expect(getUserPermissionsTitle({communityId: 11})).toBe('EditAdmin');
    expect(getUserPermissionsTitle({addingBot: {existingAdmin: false}})).toBe('AddBot');
    expect(getUserPermissionsTitle({addingBot: {existingAdmin: true}, editingAdmin: true})).toBe('EditAdmin');
    expect(getUserPermissionsTitle({editingAdmin: false})).toBe('UserRestrictions');
  });

  it('shares one eventable constructor and both openers across every registry binding', () => {
    const registry = readFileSync(resolve('src/components/solidJsTabs/tabs.js'), 'utf8');
    const provided = readFileSync(resolve('src/components/solidJsTabs/providedTabs.js'), 'utf8');
    expect(registry).toContain(`import {
    AppUserPermissionsTab,
    openCommunityUserPermissionsTab,
    openUserPermissionsTab
} from '@components/vueTabs/userPermissionsNavigation'`);
    expect(registry).toContain(`export {
    AppUserPermissionsTab,
    openCommunityUserPermissionsTab,
    openUserPermissionsTab
} from '@components/vueTabs/userPermissionsNavigation'`);
    expect(registry).not.toMatch(/export const AppUserPermissionsTab|function openUserPermissionsTab|function openCommunityUserPermissionsTab/);
    expect(provided).toContain(`import {AppUserPermissionsTab} from '@components/vueTabs/userPermissionsNavigation'`);

    const tab = new AppUserPermissionsTab();
    const onClose = vi.fn();
    tab.eventListener.addEventListener('close', onClose);
    tab.onClose();
    expect(onClose).toHaveBeenCalledOnce();
  });
});
