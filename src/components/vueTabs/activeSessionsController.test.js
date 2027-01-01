import '@helpers/peerIdPolyfill';
import {createActiveSessionsController} from '@components/vueTabs/activeSessionsController';
import {mockBackend} from '@/tests/helpers/mockBackend';
import {BACKEND_EVENTS} from '@backend';

function eventSource() {
  const listeners = new Map();
  return {
    addEventListener: (name, listener) => listeners.set(name, listener),
    removeEventListener(name, listener) {
      if(listeners.get(name) === listener) listeners.delete(name);
    },
    dispatch: (name, value) => listeners.get(name)?.(value)
  };
}

function authorization(hash, current) {
  return {
    _: 'authorization',
    app_name: 'Test app',
    app_version: '1.0',
    country: 'Testland',
    date_active: 1700000000,
    date_created: 1690000000,
    device_model: 'Browser',
    hash,
    ip: '192.0.2.1',
    pFlags: {current},
    platform: 'Web',
    system_version: 'Test OS'
  };
}

function connectedBot(botId = 77) {
  return {_: 'connectedBot', bot_id: botId, date: 1700000000, device: 'Browser', location: 'Testland'};
}

function setup(overrides = {}) {
  const resetAuthorization = overrides.resetAuthorization || vi.fn(async() => true);
  const resetAuthorizations = overrides.resetAuthorizations || vi.fn(async() => true);
  const updateConnectedBot = overrides.updateConnectedBot || vi.fn(async() => undefined);
  const onError = vi.fn();
  mockBackend({
    account: {resetAuthorization, resetAuthorizations},
    business: {updateConnectedBot}
  });
  const controller = createActiveSessionsController({
    authorizations: {
      sessions: [authorization(0, true), authorization(11, false)]
    },
    connectedBot: connectedBot(),
    eventSource: overrides.eventSource,
    onError
  });
  return {controller, onError, resetAuthorization, resetAuthorizations, updateConnectedBot};
}

describe('active sessions controller', () => {
  it('routes individual and all-session mutations through backend services', async() => {
    const state = setup();
    const session = state.controller.getSnapshot().rows.find((row) => row.kind === 'authorization');
    expect(await state.controller.terminateAuthorization(session)).toBe(true);
    expect(state.resetAuthorization).toHaveBeenCalledWith('11');
    expect(state.controller.getSnapshot().rows.map((row) => row.kind)).toEqual(['connected_bot']);

    expect(await state.controller.terminateAll(true)).toBe(true);
    expect(state.resetAuthorizations).toHaveBeenCalledOnce();
    expect(state.updateConnectedBot).toHaveBeenCalledWith({previousBotId: 77});
    expect(state.controller.getSnapshot().rows).toEqual([]);
  });

  it('guards duplicate mutations and reports manager errors', async() => {
    let resolveReset;
    const resetAuthorization = vi.fn(() => new Promise((resolve) => resolveReset = resolve));
    const state = setup({resetAuthorization});
    const row = state.controller.getSnapshot().rows.find((item) => item.kind === 'authorization');
    const first = state.controller.terminateAuthorization(row);
    expect(state.controller.getSnapshot().rows.find((item) => item.id === row.id).disabled).toBe(true);
    expect(await state.controller.terminateAuthorization(row)).toBe(false);
    resolveReset(false);
    expect(await first).toBe(false);
    expect(state.onError).toHaveBeenCalledWith(undefined);

    const freshError = {type: 'FRESH_RESET_AUTHORISATION_FORBIDDEN'};
    state.resetAuthorizations.mockRejectedValueOnce(freshError);
    expect(await state.controller.terminateAll(false)).toBe(false);
    expect(state.onError).toHaveBeenLastCalledWith(freshError);
    expect(state.controller.getSnapshot().isTerminatingAll).toBe(false);
  });

  it('refreshes the connected bot from events and unregisters on disposal', () => {
    const source = eventSource();
    const state = setup({eventSource: source});
    const nextBot = connectedBot(88);
    source.dispatch(BACKEND_EVENTS.CHAT_AUTOMATION_UPDATE, nextBot);
    expect(state.controller.getSnapshot().connectedBot).toBe(nextBot);
    state.controller.dispose();
    source.dispatch(BACKEND_EVENTS.CHAT_AUTOMATION_UPDATE, undefined);
    expect(state.controller.getSnapshot().connectedBot).toBe(nextBot);
  });
});
