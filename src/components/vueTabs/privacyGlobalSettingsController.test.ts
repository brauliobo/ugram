import {afterEach, describe, expect, it, vi} from 'vitest';
import type {GlobalPrivacySettings, InputUser, PrivacyRule} from '@layer';

vi.mock('@/vue/adapters', () => ({
  createManagerAccess: vi.fn()
}));

import type {PrivacyGlobalManager} from '@components/vueTabs/privacyGlobalSettingsController';
import {
  GiftsPrivacyController,
  LastSeenPrivacyController
} from '@components/vueTabs/privacyGlobalSettingsController';

function createManager(rules: PrivacyRule[] = [{_: 'privacyValueAllowContacts'}]) {
  const manager: PrivacyGlobalManager = {
    getPrivacy: vi.fn(async() => rules),
    setPrivacy: vi.fn(async() => undefined),
    getUserInput: vi.fn(async() => ({} as InputUser)),
    setGlobalPrivacySettings: vi.fn(async(settings) => settings)
  };
  return manager;
}

function createTabCallback() {
  return vi.fn();
}

const globalPrivacy: GlobalPrivacySettings = {
  _: 'globalPrivacySettings',
  pFlags: {}
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('privacy global settings controllers', () => {
  it('saves the last-seen privacy section and global read-time setting on close', async() => {
    const managers = createManager();
    const onPrivacySaved = createTabCallback();
    const controller = new LastSeenPrivacyController({
      globalPrivacy,
      managers,
      premium: false,
      onPrivacySaved
    });

    await controller.section.ready;
    controller.draft.hideReadTime = true;
    await controller.destroy();
    await controller.destroy();

    expect(managers.setPrivacy).toHaveBeenCalledOnce();
    expect(managers.setGlobalPrivacySettings).toHaveBeenCalledWith(expect.objectContaining({
      pFlags: expect.objectContaining({hide_read_marks: true})
    }));
    expect(onPrivacySaved).toHaveBeenCalledOnce();
    await expect(onPrivacySaved.mock.calls[0][0]).resolves.toMatchObject({
      pFlags: expect.objectContaining({hide_read_marks: true})
    });
  });

  it('gates gift changes for non-premium users and saves all premium flags', async() => {
    const managers = createManager();
    const onPrivacySaved = createTabCallback();
    const controller = new GiftsPrivacyController({
      globalPrivacy,
      managers,
      premium: false,
      onPrivacySaved
    });

    expect(controller.setGiftType('disallow_limited_stargifts', false)).toBe(false);
    expect(controller.setShowGiftsButton(true)).toBe(false);
    controller.setPremium(true);
    expect(controller.setGiftType('disallow_limited_stargifts', false)).toBe(true);
    expect(controller.setShowGiftsButton(true)).toBe(true);

    await controller.destroy();

    expect(managers.setGlobalPrivacySettings).toHaveBeenCalledWith(expect.objectContaining({
      pFlags: expect.objectContaining({display_gifts_button: true}),
      disallowed_gifts: expect.objectContaining({
        pFlags: expect.objectContaining({disallow_limited_stargifts: true})
      })
    }));
    expect(onPrivacySaved).toHaveBeenCalledOnce();
  });
});
