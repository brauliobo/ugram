import '@helpers/peerIdPolyfill';
import type {GlobalPrivacySettings, InputPrivacyRule, InputUser, PrivacyRule} from '@layer';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {
  createMessagesPrivacyDraft,
  createMessagesPrivacyRules,
  getAllowedMessagesPeerIds,
  getCurrentMessagesPrivacyOption,
  getStarsRangeState,
  MessagesPrivacyController,
  MessagesPrivacyOption,
  totalStars,
  totalUnits
} from '@components/vueTabs/privacyMessagesModel';

const userPeerId = (11 as UserId).toPeerId();
const chatPeerId = (42 as ChatId).toPeerId(true);
const globalPrivacy: GlobalPrivacySettings = {
  _: 'globalPrivacySettings',
  pFlags: {},
  noncontact_peers_paid_stars: 250
};
const privacyRules: PrivacyRule[] = [{
  _: 'privacyValueAllowUsers',
  users: [11]
} as PrivacyRule, {
  _: 'privacyValueAllowChatParticipants',
  chats: [42]
} as PrivacyRule];

function createManagers() {
  const savedGlobals: GlobalPrivacySettings[] = [];
  const savedRules: InputPrivacyRule[][] = [];
  const managers = {
    getPrivacy: vi.fn(async() => privacyRules),
    getGlobalPrivacySettings: vi.fn(async() => globalPrivacy),
    setGlobalPrivacySettings: vi.fn(async(settings: GlobalPrivacySettings) => {
      savedGlobals.push(settings);
      return settings;
    }),
    setPrivacy: vi.fn(async(_inputKey: string, rules: InputPrivacyRule[]) => {
      savedRules.push(rules);
    }),
    getUserInput: vi.fn(async() => ({} as InputUser))
  };

  return {managers, savedGlobals, savedRules};
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('privacy messages model', () => {
  it('maps paid settings, peer exceptions, and the non-linear Stars range', () => {
    expect(getCurrentMessagesPrivacyOption(globalPrivacy, true)).toBe(MessagesPrivacyOption.Paid);
    expect(getCurrentMessagesPrivacyOption(globalPrivacy, false)).toBe(MessagesPrivacyOption.Everybody);
    expect(getAllowedMessagesPeerIds(privacyRules)).toEqual([userPeerId, chatPeerId]);
    expect(createMessagesPrivacyDraft(globalPrivacy, privacyRules, true)).toEqual({
      option: MessagesPrivacyOption.Paid,
      stars: 250,
      chosenPeers: [userPeerId, chatPeerId]
    });
    expect(totalUnits).toBe(106);
    expect(totalStars).toBe(10000);
    expect(getStarsRangeState(250)).toEqual({min: 1, units: 46, normalized: 45 / 105});
  });

  it('builds the default, chat, and user privacy rules through manager input conversion', async() => {
    const getUserInput = vi.fn(async() => ({} as InputUser));
    const rules = await createMessagesPrivacyRules([userPeerId, chatPeerId], getUserInput);

    expect(getUserInput).toHaveBeenCalledWith(11);
    expect(rules).toEqual([
      {_: 'inputPrivacyValueAllowContacts'},
      {_: 'inputPrivacyValueAllowChatParticipants', chats: [42]},
      {_: 'inputPrivacyValueAllowUsers', users: [{}]}
    ]);
  });

  it('gates premium options and saves global settings plus paid exceptions once', async() => {
    const {managers, savedGlobals, savedRules} = createManagers();
    const onSaved = vi.fn();
    const close = vi.fn();
    const controller = new MessagesPrivacyController({
      managers,
      isPremium: true,
      onSaved,
      close
    });

    await controller.ready;
    expect(controller.getSnapshot().hasChanges).toBe(false);
    controller.setChosenPeers([userPeerId]);
    controller.setStars(500);
    expect(controller.getSnapshot().hasChanges).toBe(true);

    await controller.save();

    expect(managers.setGlobalPrivacySettings).toHaveBeenCalledWith(expect.objectContaining({
      noncontact_peers_paid_stars: 500
    }));
    expect(savedGlobals).toHaveLength(1);
    expect(savedRules).toHaveLength(1);
    expect(onSaved).toHaveBeenCalledOnce();
    await expect(onSaved.mock.calls[0][0]).resolves.toMatchObject({
      noncontact_peers_paid_stars: 500
    });
    expect(close).toHaveBeenCalledOnce();

    const nonPremiumController = new MessagesPrivacyController({
      managers,
      isPremium: false,
      onSaved: vi.fn(),
      close: vi.fn()
    });
    await nonPremiumController.ready;
    expect(nonPremiumController.setOption(MessagesPrivacyOption.Paid)).toBe(false);
    expect(nonPremiumController.setOption(MessagesPrivacyOption.ContactsAndPremium)).toBe(false);
    nonPremiumController.destroy();
    controller.destroy();
  });
});
