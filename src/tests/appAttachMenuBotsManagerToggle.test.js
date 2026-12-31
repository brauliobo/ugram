import {describe, expect, it, vi} from 'vitest';
import AppAttachMenuBotsManager from '@appManagers/appAttachMenuBotsManager';

function createManager(invokeImpl) {
  const manager = new AppAttachMenuBotsManager();
  const events = [];
  manager.attachMenuBots = new Map();
  manager.rootScope = {
    dispatchEvent: vi.fn((name, payload) => {
      events.push({name, payload});
    })
  };
  manager.appUsersManager = {
    getUserInput: vi.fn((botId) => ({_: 'inputUser', user_id: botId, access_hash: 'h'}))
  };
  manager.apiManager = {
    invokeApiSingleProcess: vi.fn(invokeImpl)
  };
  return {manager, events};
}

describe('AppAttachMenuBotsManager.toggleBotInAttachMenu command', () => {
  it('optimistically activates an inactive bot, emits attach_menu_bot, and never mutates the previous frozen entity', async() => {
    let resolveRpc;
    const {manager, events} = createManager(() => new Promise((resolve) => {
      resolveRpc = resolve;
    }));
    const frozenBot = Object.freeze({
      _: 'attachMenuBot',
      bot_id: 42,
      short_name: 'ShopBot',
      pFlags: Object.freeze({inactive: true, show_in_attach_menu: true})
    });
    manager.attachMenuBots.set(42, frozenBot);
    manager.attachMenuBotsArr = [frozenBot];

    const promise = manager.toggleBotInAttachMenu(42, true, true);

    // Optimistic state is visible immediately before RPC resolves:
    const optimistic = manager.getAttachMenuBotCached(42);
    expect(optimistic).not.toBe(frozenBot);
    expect(optimistic.pFlags.inactive).toBeUndefined();
    expect(frozenBot.pFlags.inactive).toBe(true);
    expect(manager.attachMenuBotsArr[0]).toBe(optimistic);
    expect(events).toEqual([{name: 'attach_menu_bot', payload: optimistic}]);

    resolveRpc(true);
    const result = await promise;
    expect(result).toBe(optimistic);
    expect(manager.apiManager.invokeApiSingleProcess).toHaveBeenCalledWith({
      method: 'messages.toggleBotInAttachMenu',
      params: {
        bot: {_: 'inputUser', user_id: 42, access_hash: 'h'},
        enabled: true,
        write_allowed: true
      }
    });
  });

  it('supports undo (disabling an active bot sets pFlags.inactive and emits attach_menu_bot)', async() => {
    const {manager, events} = createManager(async() => true);
    const activeBot = Object.freeze({
      _: 'attachMenuBot',
      bot_id: 77,
      short_name: 'WalletBot',
      pFlags: Object.freeze({show_in_side_menu: true})
    });
    manager.attachMenuBots.set(77, activeBot);

    const updated = await manager.toggleBotInAttachMenu(77, false);
    expect(updated.pFlags.inactive).toBe(true);
    expect(activeBot.pFlags.inactive).toBeUndefined();
    expect(manager.getAttachMenuBotCached(77)).toBe(updated);
    expect(events).toEqual([{name: 'attach_menu_bot', payload: updated}]);
  });

  it('rolls back cached entity and re-emits attach_menu_bot when the RPC fails', async() => {
    const rpcError = new Error('RPC_FAILED');
    const {manager, events} = createManager(async() => {
      throw rpcError;
    });
    const frozenBot = Object.freeze({
      _: 'attachMenuBot',
      bot_id: 99,
      short_name: 'FailBot',
      pFlags: Object.freeze({inactive: true})
    });
    manager.attachMenuBots.set(99, frozenBot);
    manager.attachMenuBotsArr = [frozenBot];

    await expect(manager.toggleBotInAttachMenu(99, true, true)).rejects.toThrow('RPC_FAILED');

    expect(manager.getAttachMenuBotCached(99)).toBe(frozenBot);
    expect(manager.attachMenuBotsArr[0]).toBe(frozenBot);
    expect(events).toHaveLength(2);
    expect(events[0].payload.pFlags.inactive).toBeUndefined();
    expect(events[1]).toEqual({name: 'attach_menu_bot', payload: frozenBot});
  });
});
