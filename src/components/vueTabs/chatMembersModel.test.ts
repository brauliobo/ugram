import '@helpers/peerIdPolyfill';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {Chat, ChatFull} from '@layer';
import {
  createChatMembersController,
  getChatMembersState,
  type ChatMembersManagers
} from '@components/vueTabs/chatMembersModel';

const chat = {
  _: 'chat',
  id: 42,
  title: 'Members',
  participants_count: 250,
  pFlags: {creator: true}
} as Chat.chat;

function makeManagers(overrides: Partial<ChatMembersManagers> = {}): ChatMembersManagers {
  return {
    appChatsManager: {
      getChat: vi.fn().mockResolvedValue(chat),
      isBroadcast: vi.fn().mockResolvedValue(false),
      toggleParticipantsHidden: vi.fn().mockResolvedValue(undefined)
    },
    appProfileManager: {
      getChannelFull: vi.fn().mockResolvedValue({pFlags: {participants_hidden: true}} as ChatFull.channelFull)
    },
    getAppConfig: vi.fn().mockResolvedValue({hidden_members_group_size_min: 200}),
    ...overrides
  };
}

describe('chat members model', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('derives member controls from chat rights and the app-config threshold', () => {
    const state = getChatMembersState(
      chat,
      false,
      {pFlags: {participants_hidden: true}} as ChatFull.channelFull,
      200
    );

    expect(state).toEqual({
      titleKey: 'GroupMembers',
      canAddMembers: true,
      canHideMembers: true,
      participantsHidden: true
    });
  });

  it('loads through managers and delegates the hide-members mutation', async() => {
    const managers = makeManagers();
    const controller = createChatMembersController({chatId: 42 as ChatId, managers});

    await expect(controller.load()).resolves.toMatchObject({
      canHideMembers: true,
      participantsHidden: true
    });
    await controller.toggleParticipantsHidden(false);

    expect(managers.appChatsManager.getChat).toHaveBeenCalledWith(42);
    expect(managers.appChatsManager.isBroadcast).toHaveBeenCalledWith(42);
    expect(managers.appProfileManager.getChannelFull).toHaveBeenCalledWith(42);
    expect(managers.getAppConfig).toHaveBeenCalledOnce();
    expect(managers.appChatsManager.toggleParticipantsHidden).toHaveBeenCalledWith(42, false);
  });

  it('does not mutate through managers after disposal', async() => {
    const managers = makeManagers();
    const controller = createChatMembersController({chatId: 42 as ChatId, managers});

    controller.dispose();
    await expect(controller.load()).resolves.toBeUndefined();
    await controller.toggleParticipantsHidden(true);

    expect(managers.appChatsManager.getChat).not.toHaveBeenCalled();
    expect(managers.appChatsManager.toggleParticipantsHidden).not.toHaveBeenCalled();
  });
});
