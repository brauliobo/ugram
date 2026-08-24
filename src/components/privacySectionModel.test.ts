import {afterEach, describe, expect, it, vi} from 'vitest';
import type {InputUser, PrivacyRule} from '@layer';
import PrivacySectionController, {
  PrivacyPremiumSource,
  PrivacySectionManager
} from '@components/privacySectionModel';
import PrivacyType from '@appManagers/utils/privacy/privacyType';

function createManager(rules: PrivacyRule[] = [{_: 'privacyValueAllowContacts'}]) {
  return {
    getPrivacy: vi.fn(async() => rules),
    setPrivacy: vi.fn(async() => undefined),
    getUserInput: vi.fn(async() => ({} as InputUser))
  } satisfies PrivacySectionManager;
}

function createPremiumSource(initial = false) {
  let premium = initial;
  const listeners = new Set<(value: boolean) => void>();
  const source: PrivacyPremiumSource & {set: (value: boolean) => void} = {
    get: () => premium,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set: (value) => {
      premium = value;
      listeners.forEach((listener) => listener(value));
    }
  };
  return source;
}

function createPeerId(isChat: boolean, id: number) {
  return {
    isAnyChat: () => isChat,
    toChatId: () => id
  } as unknown as PeerId;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('PrivacySectionController', () => {
  it('loads, summarizes, and saves privacy choices with exceptions', async() => {
    const managers = createManager();
    const controller = new PrivacySectionController({
      title: 'Privacy.Bio',
      inputKey: 'inputPrivacyKeyAbout',
      captions: ['Nobody caption', 'Contacts caption', 'Everybody caption'],
      managers,
      allowMiniApps: true
    });
    const userPeerId = createPeerId(false, 10);
    const chatPeerId = createPeerId(true, 20);

    await controller.ready;

    expect(controller.type).toBe(PrivacyType.Contacts);
    expect(controller.getSnapshot().caption).toBe('Contacts caption');

    controller.setExceptionSelection('allow', [userPeerId, chatPeerId], new Set(['miniapps']));
    controller.setExceptionSelection('disallow', [userPeerId]);

    expect(controller.getSnapshot().exceptions.allow.summary).toEqual([
      {key: 'Users', args: [1]},
      {key: 'Chats', args: [1]},
      {key: 'PrivacyMiniApps'}
    ]);
    expect(controller.getSnapshot().exceptions.disallow.summary).toEqual([{key: 'Users', args: [1]}]);

    await controller.destroy();
    await controller.destroy();

    expect(managers.setPrivacy).toHaveBeenCalledOnce();
    expect(managers.setPrivacy).toHaveBeenCalledWith('inputPrivacyKeyAbout', expect.arrayContaining([
      {_: 'inputPrivacyValueAllowContacts'},
      {_: 'inputPrivacyValueAllowChatParticipants', chats: [20]},
      {_: 'inputPrivacyValueAllowBots'},
      {_: 'inputPrivacyValueDisallowUsers', users: [{}]}
    ]));
  });

  it('locks premium-only settings and restores the saved type on premium changes', async() => {
    const managers = createManager();
    const premium = createPremiumSource();
    const controller = new PrivacySectionController({
      title: 'PrivacyVoiceMessagesTitle',
      inputKey: 'inputPrivacyKeyVoiceMessages',
      captions: ['Nobody caption', 'Contacts caption', 'Everybody caption'],
      premiumOnly: true,
      premiumCaption: 'Premium caption',
      premium,
      managers
    });

    await controller.ready;

    expect(controller.type).toBe(PrivacyType.Everybody);
    expect(controller.getSnapshot()).toMatchObject({
      locked: true,
      caption: 'Premium caption',
      showExceptions: false
    });
    expect(controller.setType(PrivacyType.Contacts)).toBe(false);

    premium.set(true);
    expect(controller.getSnapshot()).toMatchObject({
      type: PrivacyType.Contacts,
      locked: false,
      caption: 'Contacts caption',
      showExceptions: true
    });

    premium.set(false);
    expect(controller.getSnapshot()).toMatchObject({
      type: PrivacyType.Everybody,
      locked: true,
      caption: 'Premium caption'
    });

    await controller.destroy();
    expect(managers.setPrivacy).not.toHaveBeenCalled();
    premium.set(true);
    expect(controller.getSnapshot().type).toBe(PrivacyType.Everybody);
  });
});
