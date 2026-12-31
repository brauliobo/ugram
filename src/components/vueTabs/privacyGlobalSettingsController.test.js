import {afterEach, describe, expect, it, vi} from 'vitest';
import {GiftsPrivacyController, LastSeenPrivacyController} from '@components/vueTabs/privacyGlobalSettingsController';
import {mockBackend} from '@/tests/helpers/mockBackend';

function setupServices(rules = [{_: 'privacyValueAllowContacts'}]) {
  const privacy = {
    getPrivacy: vi.fn(async() => rules),
    setPrivacy: vi.fn(async() => undefined),
    setGlobalPrivacySettings: vi.fn(async(settings) => settings)
  };
  const users = {
    resolveUserRef: vi.fn(async() => ({}))
  };
  mockBackend({privacy, users});
  return {privacy, users};
}

function createTabCallback() {
  return vi.fn();
}

const globalPrivacy = {
  _: 'globalPrivacySettings',
  pFlags: {}
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('privacy global settings controllers', () => {
  it('saves the last-seen privacy section and global read-time setting on close', async() => {
    const {privacy} = setupServices();
    const onPrivacySaved = createTabCallback();
    const controller = new LastSeenPrivacyController({
      globalPrivacy,
      premium: false,
      onPrivacySaved
    });
    await controller.section.ready;
    controller.draft.hideReadTime = true;
    await controller.destroy();
    await controller.destroy();
    expect(privacy.setPrivacy).toHaveBeenCalledOnce();
    expect(privacy.setGlobalPrivacySettings).toHaveBeenCalledWith(expect.objectContaining({
      pFlags: expect.objectContaining({hide_read_marks: true})
    }));
    expect(onPrivacySaved).toHaveBeenCalledOnce();
    await expect(onPrivacySaved.mock.calls[0][0]).resolves.toMatchObject({
      pFlags: expect.objectContaining({hide_read_marks: true})
    });
  });

  it('gates gift changes for non-premium users and saves all premium flags', async() => {
    const {privacy} = setupServices();
    const onPrivacySaved = createTabCallback();
    const controller = new GiftsPrivacyController({
      globalPrivacy,
      premium: false,
      onPrivacySaved
    });
    expect(controller.setGiftType('disallow_limited_stargifts', false)).toBe(false);
    expect(controller.setShowGiftsButton(true)).toBe(false);
    controller.setPremium(true);
    expect(controller.setGiftType('disallow_limited_stargifts', false)).toBe(true);
    expect(controller.setShowGiftsButton(true)).toBe(true);
    await controller.destroy();
    expect(privacy.setGlobalPrivacySettings).toHaveBeenCalledWith(expect.objectContaining({
      pFlags: expect.objectContaining({display_gifts_button: true}),
      disallowed_gifts: expect.objectContaining({
        pFlags: expect.objectContaining({disallow_limited_stargifts: true})
      })
    }));
    expect(onPrivacySaved).toHaveBeenCalledOnce();
  });
});
