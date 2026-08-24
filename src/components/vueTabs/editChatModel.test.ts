import type {Chat, ChatFull} from '@layer';
import {canSaveEditChat, createEditChatController} from '@components/vueTabs/editChatModel';

function chat() {
  return {
    _: 'channel',
    id: 77,
    title: 'Old title',
    pFlags: {broadcast: true, creator: true},
    usernames: []
  } as unknown as Chat.channel;
}

function full() {
  return {
    _: 'channelFull',
    id: 77,
    about: 'Old about',
    pFlags: {}
  } as unknown as ChatFull.channelFull;
}

describe('editChatModel', () => {
  it('only enables saving when editable fields changed and remain valid', () => {
    const base = {chat: chat(), chatFull: full(), title: 'Old title', about: 'Old about', isSaving: false};
    expect(canSaveEditChat(base)).toBe(false);
    expect(canSaveEditChat({...base, title: 'New title'})).toBe(true);
    expect(canSaveEditChat({...base, title: '  '})).toBe(false);
  });

  it('loads the chat, saves title/about through managers, and toggles channel settings', async() => {
    const calls: unknown[] = [];
    const controller = createEditChatController({
      payload: {chatId: 77 as ChatId},
      managers: {
        appChatsManager: {
          getChat: async() => chat(),
          editTitle: async(_chatId: ChatId, value: string) => calls.push(['title', _chatId, value]),
          editAbout: async(_chatId: ChatId, value: string) => calls.push(['about', _chatId, value]),
          isBroadcast: async() => true,
          toggleForum: async(_chatId: ChatId, value: boolean) => calls.push(['forum', _chatId, value]),
          toggleAutotranslation: async(_chatId: ChatId, value: boolean) => calls.push(['translation', _chatId, value]),
          toggleSignatures: async(_chatId: ChatId, value: boolean, profiles: boolean) => calls.push(['signatures', _chatId, value, profiles]),
          togglePreHistoryHidden: async(_chatId: ChatId, value: boolean) => calls.push(['history', _chatId, value])
        },
        appProfileManager: {getChatFull: async() => full()}
      } as any
    });

    await controller.load();
    controller.setTitle('New title');
    controller.setAbout('New about');
    expect(await controller.save()).toBe(true);
    await controller.toggleAutotranslation(true);
    await controller.toggleSignatures(true, true);
    expect(calls).toEqual([
      ['title', 77, 'New title'],
      ['about', 77, 'New about'],
      ['translation', 77, true],
      ['signatures', 77, true, true]
    ]);
    controller.dispose();
  });
});
