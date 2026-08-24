import '@helpers/peerIdPolyfill';
import type {ConnectedBot} from '@layer';
import {
  createConnectedBotSessionController,
  type ConnectedBotSessionManagers
} from '@components/vueTabs/connectedBotSessionModel';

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

function connectedBot(botId = 77, device = 'Browser'): ConnectedBot.connectedBot {
  return {
    _: 'connectedBot',
    bot_id: botId,
    date: 1700000000,
    device,
    location: 'Testland'
  } as ConnectedBot.connectedBot;
}

function managers(updateConnectedBot: ConnectedBotSessionManagers['appBusinessManager']['updateConnectedBot']) {
  return {
    appBusinessManager: {updateConnectedBot}
  } as ConnectedBotSessionManagers;
}

describe('connected bot session controller', () => {
  it('updates the displayed session and closes for another bot', () => {
    const source = eventSource();
    const onClose = vi.fn();
    const controller = createConnectedBotSessionController({
      connectedBot: connectedBot(),
      managers: managers(vi.fn(async() => undefined)),
      confirmTermination: vi.fn(async() => true),
      eventSource: source,
      onClose
    });
    const snapshots: ReturnType<typeof controller.getSnapshot>[] = [];
    controller.subscribe((snapshot) => snapshots.push(snapshot));
    const updatedBot = connectedBot(77, 'Updated browser');

    source.dispatch('chat_automation_update', updatedBot);

    expect(controller.getSnapshot().connectedBot).toBe(updatedBot);
    expect(snapshots[snapshots.length - 1]?.connectedBot.device).toBe('Updated browser');

    source.dispatch('chat_automation_update', connectedBot(78));
    expect(onClose).toHaveBeenCalledOnce();

    source.dispatch('chat_automation_update', connectedBot(79));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('confirms and routes termination through the business manager', async() => {
    const updateConnectedBot = vi.fn(async() => undefined);
    const confirmTermination = vi.fn(async() => true);
    const controller = createConnectedBotSessionController({
      connectedBot: connectedBot(),
      managers: managers(updateConnectedBot),
      confirmTermination,
      onClose: vi.fn()
    });

    expect(await controller.terminate()).toBe(true);
    expect(confirmTermination).toHaveBeenCalledOnce();
    expect(updateConnectedBot).toHaveBeenCalledWith({previousBotId: 77});
    expect(controller.getSnapshot().isTerminating).toBe(false);
  });

  it('skips canceled termination and reports manager failures', async() => {
    const updateConnectedBot = vi.fn(async() => {
      throw new Error('failed');
    });
    const onError = vi.fn();
    const canceledController = createConnectedBotSessionController({
      connectedBot: connectedBot(),
      managers: managers(updateConnectedBot),
      confirmTermination: vi.fn(async() => false),
      onClose: vi.fn(),
      onError
    });

    expect(await canceledController.terminate()).toBe(false);
    expect(updateConnectedBot).not.toHaveBeenCalled();

    const failedController = createConnectedBotSessionController({
      connectedBot: connectedBot(),
      managers: managers(updateConnectedBot),
      confirmTermination: vi.fn(async() => true),
      onClose: vi.fn(),
      onError
    });

    expect(await failedController.terminate()).toBe(false);
    expect(onError).toHaveBeenCalledWith(expect.any(Error));
  });

  it('unsubscribes from updates when disposed', () => {
    const source = eventSource();
    const onClose = vi.fn();
    const controller = createConnectedBotSessionController({
      connectedBot: connectedBot(),
      managers: managers(vi.fn(async() => undefined)),
      confirmTermination: vi.fn(async() => true),
      eventSource: source,
      onClose
    });

    controller.dispose();
    source.dispatch('chat_automation_update', undefined);

    expect(onClose).not.toHaveBeenCalled();
  });
});
