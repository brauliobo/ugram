import '@helpers/peerIdPolyfill';
import {createConnectedBotSessionController} from '@components/vueTabs/connectedBotSessionModel';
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

function connectedBot(botId = 77, device = 'Browser') {
  return {_: 'connectedBot', bot_id: botId, date: 1700000000, device, location: 'Testland'};
}

function setup(overrides = {}) {
  const updateConnectedBot = overrides.updateConnectedBot || vi.fn(async() => undefined);
  const onClose = vi.fn();
  const onError = vi.fn();
  mockBackend({business: {updateConnectedBot}});
  const controller = createConnectedBotSessionController({
    connectedBot: connectedBot(),
    eventSource: overrides.eventSource,
    onClose,
    onError
  });
  return {controller, onClose, onError, updateConnectedBot};
}

describe('connected bot session controller', () => {
  it('updates the current bot and closes once when the bot changes', () => {
    const source = eventSource();
    const state = setup({eventSource: source});
    const updated = connectedBot(77, 'Updated browser');
    source.dispatch(BACKEND_EVENTS.CHAT_AUTOMATION_UPDATE, updated);
    expect(state.controller.getSnapshot().connectedBot).toBe(updated);
    source.dispatch(BACKEND_EVENTS.CHAT_AUTOMATION_UPDATE, connectedBot(78));
    source.dispatch(BACKEND_EVENTS.CHAT_AUTOMATION_UPDATE, connectedBot(79));
    expect(state.onClose).toHaveBeenCalledOnce();
  });

  it('guards duplicate termination and reports failures', async() => {
    let rejectUpdate;
    const updateConnectedBot = vi.fn(() => new Promise((_resolve, reject) => rejectUpdate = reject));
    const state = setup({updateConnectedBot});
    const first = state.controller.terminate();
    expect(state.controller.getSnapshot().isTerminating).toBe(true);
    expect(await state.controller.terminate()).toBe(false);
    const error = new Error('failed');
    rejectUpdate(error);
    expect(await first).toBe(false);
    expect(state.onError).toHaveBeenCalledWith(error);
    expect(state.controller.getSnapshot().isTerminating).toBe(false);
  });

  it('unsubscribes and suppresses close after disposal', () => {
    const source = eventSource();
    const state = setup({eventSource: source});
    state.controller.dispose();
    source.dispatch(BACKEND_EVENTS.CHAT_AUTOMATION_UPDATE, undefined);
    expect(state.onClose).not.toHaveBeenCalled();
  });
});
