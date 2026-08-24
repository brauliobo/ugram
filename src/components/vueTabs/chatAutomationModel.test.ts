import '@helpers/peerIdPolyfill';
import {afterEach, describe, expect, it, vi} from 'vitest';
import type {ConnectedBot} from '@layer';
import {
  CHAT_AUTOMATION_RIGHT_GROUPS,
  createChatAutomationController,
  type ChatAutomationManagers
} from '@components/vueTabs/chatAutomationModel';

function connectedBot(recipients?: ConnectedBot.connectedBot['recipients']): ConnectedBot.connectedBot {
  return {
    _: 'connectedBot',
    bot_id: 42,
    recipients: recipients || {
      _: 'businessBotRecipients',
      pFlags: {exclude_selected: true}
    },
    rights: {
      _: 'businessBotRights',
      pFlags: {reply: true, read_messages: true}
    },
    date: 1,
    device: 'Chromium',
    location: 'Testland'
  };
}

function managers(overrides: Partial<ChatAutomationManagers> = {}): ChatAutomationManagers {
  return {
    appBusinessManager: {
      searchBusinessBots: vi.fn().mockResolvedValue({userIds: [77]}),
      updateConnectedBot: vi.fn().mockResolvedValue(undefined),
      ...overrides.appBusinessManager
    },
    appUsersManager: {
      getUser: vi.fn().mockResolvedValue({
        _: 'user',
        id: 42,
        username: 'automation_bot',
        pFlags: {}
      }),
      ...overrides.appUsersManager
    }
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('chat automation controller', () => {
  it('keeps connected bot state and exposes recipient picker boundaries', () => {
    const controller = createChatAutomationController({
      connectedBot: connectedBot({
        _: 'businessBotRecipients',
        pFlags: {exclude_selected: true, contacts: true},
        users: [10],
        exclude_users: [20]
      }),
      managers: managers()
    });

    expect(controller.getSnapshot()).toMatchObject({
      botId: 42,
      excludeSelected: true,
      userIds: [10],
      excludedUserIds: [20],
      categories: {contacts: true}
    });
    expect(controller.getRecipientSectionKinds()).toEqual(['excluded']);
    expect(controller.getPickerOptions(true)).toMatchObject({
      excludeUsersOnly: true,
      selectedUserIds: [20],
      categoryKeys: []
    });

    controller.setRecipientMode(false);
    expect(controller.getRecipientSectionKinds()).toEqual(['included', 'excluded']);
    expect(controller.getSnapshot().rights).toMatchObject({reply: true, read_messages: true});
    const picker = controller.getPickerOptions(false);
    controller.applyRecipientSelection(false, [(20).toPeerId(false), (30).toPeerId(false)], new Set(['contacts']));
    expect(picker.categoryKeys).toEqual(['newChats', 'contacts', 'nonContacts']);
    expect(controller.getSnapshot()).toMatchObject({
      userIds: [20, 30],
      excludedUserIds: [],
      categories: {contacts: true}
    });

    controller.dispose();
  });

  it('debounces bot search, selects a result, and cancels work on dispose', async() => {
    vi.useFakeTimers();
    const searchBusinessBots = vi.fn().mockResolvedValue({userIds: [77]});
    const controller = createChatAutomationController({
      managers: managers({appBusinessManager: {searchBusinessBots, updateConnectedBot: vi.fn()}}),
      searchDelay: 25
    });
    const snapshots = [] as ReturnType<typeof controller.getSnapshot>[];
    controller.subscribe((snapshot) => snapshots.push(snapshot));

    controller.updateBotQuery('@preview_bot');
    await vi.advanceTimersByTimeAsync(24);
    expect(searchBusinessBots).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await Promise.resolve();
    expect(searchBusinessBots).toHaveBeenCalledWith('@preview_bot');
    expect(controller.getSnapshot().searchResults).toEqual([77]);

    controller.selectBot(77);
    expect(controller.getSnapshot()).toMatchObject({botId: 77, editingBotQuery: false});
    controller.updateBotQuery('stale');
    controller.dispose();
    await vi.advanceTimersByTimeAsync(100);
    expect(snapshots[snapshots.length - 1]?.searchResults).toEqual([]);
  });

  it('confirms grouped permissions atomically and preserves fixed rights', async() => {
    const controller = createChatAutomationController({
      connectedBot: connectedBot(),
      managers: managers()
    });
    const messages = CHAT_AUTOMATION_RIGHT_GROUPS[0];
    const confirm = vi.fn().mockResolvedValue(false);

    await controller.toggleGroup(messages, confirm);
    expect(confirm).not.toHaveBeenCalled();
    expect(controller.getSnapshot().rights).toMatchObject({
      reply: true,
      read_messages: true,
      delete_sent_messages: true,
      delete_received_messages: true
    });

    await controller.toggleRight('delete_sent_messages', true, confirm);
    expect(confirm).not.toHaveBeenCalled();
    await controller.toggleRight('transfer_stars', true, confirm);
    expect(confirm).toHaveBeenCalledWith('ChatAutomation.StarsWarning');
    expect(controller.getSnapshot().rights.transfer_stars).toBe(false);

    confirm.mockResolvedValue(true);
    await controller.toggleGroup(CHAT_AUTOMATION_RIGHT_GROUPS[2], confirm);
    expect(confirm).toHaveBeenCalledWith('ChatAutomation.GiftsAndStarsWarning');
    expect(controller.getSnapshot().rights.view_gifts).toBe(true);
    controller.dispose();
  });

  it('saves through the business manager and retains dirty edits made mid-save', async() => {
    let resolveSave!: () => void;
    const firstSave = new Promise<void>((resolve) => resolveSave = resolve);
    const updateConnectedBot = vi.fn()
    .mockImplementationOnce(() => firstSave)
    .mockResolvedValue(undefined);
    const controller = createChatAutomationController({
      connectedBot: connectedBot(),
      managers: managers({appBusinessManager: {searchBusinessBots: vi.fn(), updateConnectedBot}})
    });

    await controller.toggleRight('delete_sent_messages', true, vi.fn().mockResolvedValue(true));
    const savePromise = controller.save();
    await Promise.resolve();
    await controller.toggleRight('delete_received_messages', true, vi.fn().mockResolvedValue(true));
    resolveSave();
    await expect(savePromise).resolves.toBe(false);
    expect(controller.hasChanges()).toBe(true);
    await expect(controller.save()).resolves.toBe(true);
    expect(updateConnectedBot).toHaveBeenCalledTimes(2);
    expect(updateConnectedBot.mock.calls[1][0].rights.pFlags).toMatchObject({
      delete_sent_messages: true,
      delete_received_messages: true
    });
    controller.dispose();
  });
});
