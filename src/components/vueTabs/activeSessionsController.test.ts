import '@helpers/peerIdPolyfill';
import type {Authorization, ConnectedBot} from '@layer';
import {createActiveSessionsController, type ActiveSessionsManagers} from '@components/vueTabs/activeSessionsController';

function eventSource() {
  const listeners = new Map<string, (value: unknown) => void>();
  return {
    addEventListener(name: string, listener: (value: unknown) => void) {
      listeners.set(name, listener);
    },
    removeEventListener(name: string, listener: (value: unknown) => void) {
      if(listeners.get(name) === listener) listeners.delete(name);
    },
    dispatch(name: string, value: unknown) {
      listeners.get(name)?.(value);
    }
  };
}

function authorization(hash: number, current: boolean): Authorization.authorization {
  return {
    _: 'authorization',
    hash,
    app_name: 'Test app',
    app_version: '1.0',
    ip: '192.0.2.1',
    country: 'Testland',
    date_active: 1700000000,
    date_created: 1690000000,
    device_model: 'Browser',
    system_version: 'Test OS',
    platform: 'Web',
    pFlags: {current}
  } as Authorization.authorization;
}

function connectedBot(): ConnectedBot.connectedBot {
  return {
    _: 'connectedBot',
    bot_id: 77,
    date: 1700000000,
    device: 'Browser',
    location: 'Testland'
  } as ConnectedBot.connectedBot;
}

describe('active sessions controller', () => {
  it('routes manager mutations through the controller and removes rows after success', async() => {
    const resetAuthorization = vi.fn(async() => true);
    const resetAuthorizations = vi.fn(async() => true);
    const updateConnectedBot = vi.fn(async() => undefined);
    const managers: ActiveSessionsManagers = {
      accountManager: {resetAuthorization, resetAuthorizations},
      businessManager: {updateConnectedBot}
    };
    const snapshots = [] as ReturnType<typeof createActiveSessionsController> extends {
      subscribe: (listener: (snapshot: infer Snapshot) => void) => () => void
    } ? Snapshot[] : never[];
    const controller = createActiveSessionsController({
      authorizations: [authorization(0, true), authorization(11, false)],
      connectedBot: connectedBot(),
      managers,
      onRequestTerminate: vi.fn(),
      onError: vi.fn()
    });
    controller.subscribe((snapshot) => snapshots.push(snapshot));

    const session = controller.getSnapshot().rows.find((row) => row.kind === 'authorization');
    expect(session).toBeDefined();
    await controller.terminateAuthorization(session!);

    expect(resetAuthorization).toHaveBeenCalledWith('11');
    expect(controller.getSnapshot().rows.map((row) => row.kind)).toEqual(['connectedBot']);

    await controller.terminateAll(true);

    expect(resetAuthorizations).toHaveBeenCalledOnce();
    expect(updateConnectedBot).toHaveBeenCalledWith({previousBotId: 77});
    expect(controller.getSnapshot().rows).toEqual([]);
    expect(snapshots.length).toBeGreaterThan(2);
  });

  it('updates connected-bot state from root events and unregisters on disposal', () => {
    const source = eventSource();
    const controller = createActiveSessionsController({
      authorizations: [authorization(0, true)],
      eventSource: source,
      onRequestTerminate: vi.fn(),
      onError: vi.fn()
    });
    const snapshots = [] as {connectedBot?: ConnectedBot.connectedBot}[];
    controller.subscribe((snapshot) => snapshots.push(snapshot));
    const nextBot = connectedBot();

    source.dispatch('chat_automation_update', nextBot);
    expect(snapshots[snapshots.length - 1]?.connectedBot).toBe(nextBot);

    const snapshotCount = snapshots.length;
    controller.dispose();
    source.dispatch('chat_automation_update', undefined);
    expect(snapshots).toHaveLength(snapshotCount);
  });
});
