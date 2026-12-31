import '@helpers/peerIdPolyfill';
import {createActiveWebSessionsController} from '@components/vueTabs/activeWebSessionsController';
import {mockBackend} from '@/tests/helpers/mockBackend';

function webAuthorization(hash, botId) {
  return {
    _: 'webAuthorization',
    bot_id: botId,
    browser: 'Chromium',
    date_active: 1700000000,
    date_created: 1690000000,
    domain: 'example.test',
    hash,
    ip: '192.0.2.2',
    platform: 'Linux',
    region: 'Testland'
  };
}

function setup(overrides = {}) {
  const resetWebAuthorization = overrides.resetWebAuthorization || vi.fn(async() => undefined);
  const resetWebAuthorizations = overrides.resetWebAuthorizations || vi.fn(async() => undefined);
  const onClose = vi.fn();
  const onError = vi.fn();
  mockBackend({
    account: {resetWebAuthorization, resetWebAuthorizations}
  });
  const controller = createActiveWebSessionsController({
    authorizations: [webAuthorization(21, 91), webAuthorization(22, 92)],
    onClose,
    onError
  });
  return {controller, onClose, onError, resetWebAuthorization, resetWebAuthorizations};
}

describe('active web sessions controller', () => {
  it('removes individual rows and closes after the final session', async() => {
    const state = setup();
    await state.controller.terminate(state.controller.getSnapshot().rows[0]);
    expect(state.resetWebAuthorization).toHaveBeenCalledWith(21);
    expect(state.controller.getSnapshot().rows).toHaveLength(1);
    expect(state.onClose).not.toHaveBeenCalled();
    await state.controller.terminate(state.controller.getSnapshot().rows[0]);
    expect(state.onClose).toHaveBeenCalledOnce();
  });

  it('guards duplicate resets and restores rows after errors', async() => {
    let rejectReset;
    const resetWebAuthorization = vi.fn(() => new Promise((_resolve, reject) => rejectReset = reject));
    const state = setup({resetWebAuthorization});
    const row = state.controller.getSnapshot().rows[0];
    const first = state.controller.terminate(row);
    expect(state.controller.getSnapshot().rows[0].disabled).toBe(true);
    expect(await state.controller.terminate(row)).toBe(false);
    const error = new Error('failed');
    rejectReset(error);
    expect(await first).toBe(false);
    expect(state.onError).toHaveBeenCalledWith(error);
    expect(state.controller.getSnapshot().rows[0].disabled).toBe(false);
  });

  it('resets all sessions once and does not close after disposal', async() => {
    const state = setup();
    expect(await state.controller.terminateAll()).toBe(true);
    expect(state.resetWebAuthorizations).toHaveBeenCalledOnce();
    expect(state.onClose).toHaveBeenCalledOnce();

    const disposed = setup();
    disposed.controller.dispose();
    expect(await disposed.controller.terminateAll()).toBe(false);
    expect(disposed.onClose).not.toHaveBeenCalled();
  });
});
