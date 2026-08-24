import '@helpers/peerIdPolyfill';
import type {WebAuthorization} from '@layer';
import {createActiveWebSessionsController, type ActiveWebSessionsManagers} from '@components/vueTabs/activeWebSessionsController';

function webAuthorization(hash: number, botId: number): WebAuthorization {
  return {
    _: 'webAuthorization',
    hash,
    bot_id: botId,
    domain: 'example.test',
    browser: 'Chromium',
    platform: 'Linux',
    ip: '192.0.2.2',
    region: 'Testland',
    date_active: 1700000000,
    date_created: 1690000000
  } as WebAuthorization;
}

describe('active web sessions controller', () => {
  it('cleans individual rows and closes after the final web session', async() => {
    const resetWebAuthorization = vi.fn(async() => undefined);
    const resetWebAuthorizations = vi.fn(async() => undefined);
    const onClose = vi.fn();
    const managers: ActiveWebSessionsManagers = {
      seamlessLoginManager: {resetWebAuthorization, resetWebAuthorizations}
    };
    const controller = createActiveWebSessionsController({
      authorizations: [webAuthorization(21, 91), webAuthorization(22, 92)],
      managers,
      onClose,
      onError: vi.fn()
    });
    const snapshots = [] as ReturnType<typeof controller.getSnapshot>[];
    controller.subscribe((snapshot) => snapshots.push(snapshot));

    const first = controller.getSnapshot().rows[0];
    await controller.terminate(first);
    expect(resetWebAuthorization).toHaveBeenCalledWith(21);
    expect(controller.getSnapshot().rows).toHaveLength(1);
    expect(onClose).not.toHaveBeenCalled();

    await controller.terminate(controller.getSnapshot().rows[0]);
    expect(onClose).toHaveBeenCalledOnce();
    expect(controller.getSnapshot().rows).toEqual([]);
    expect(snapshots.some((snapshot) => snapshot.rows.length === 1)).toBe(true);
  });

  it('resets all web sessions and ignores mutations after disposal', async() => {
    const resetWebAuthorization = vi.fn(async() => undefined);
    const resetWebAuthorizations = vi.fn(async() => undefined);
    const onClose = vi.fn();
    const controller = createActiveWebSessionsController({
      authorizations: [webAuthorization(21, 91)],
      managers: {seamlessLoginManager: {resetWebAuthorization, resetWebAuthorizations}},
      onClose,
      onError: vi.fn()
    });

    await controller.terminateAll();
    expect(resetWebAuthorizations).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();

    controller.dispose();
    expect(await controller.terminate(controller.getSnapshot().rows[0])).toBe(false);
    expect(resetWebAuthorization).not.toHaveBeenCalled();
  });
});
