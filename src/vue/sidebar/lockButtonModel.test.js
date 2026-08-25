import {createLockButtonController} from '@/vue/sidebar/lockButtonModel';

function createFixture(initialEnabled = false) {
  const enabledListeners = new Set();
  const lockCalls = [];
  const controller = createLockButtonController({
    initialEnabled,
    getEnabled: async() => initialEnabled,
    subscribeEnabled(listener) {
      enabledListeners.add(listener);
      return () => enabledListeners.delete(listener);
    },
    async lock(icon) {
      lockCalls.push(icon);
    }
  });
  return {
    controller,
    lockCalls,
    publishEnabled(value) {
      enabledListeners.forEach((listener) => listener(value));
    },
    get subscriptionCount() {
      return enabledListeners.size;
    }
  };
}

describe('sidebar lock button controller', () => {
  it('tracks the initial passcode state and subsequent passcode events', async() => {
    const fixture = createFixture(true);
    const states = [];
    fixture.controller.subscribe((state) => states.push(state));

    await fixture.controller.load();
    fixture.publishEnabled(false);

    expect(states.at(-1)).toMatchObject({enabled: false, locking: false});
    fixture.controller.dispose();
    expect(fixture.subscriptionCount).toBe(0);
  });

  it('serializes lock actions and ignores them while passcode is disabled', async() => {
    let resolveLock;
    const controller = createLockButtonController({
      initialEnabled: true,
      getEnabled: async() => true,
      subscribeEnabled: () => () => {},
      lock: () => new Promise((resolve) => resolveLock = resolve)
    });

    const first = controller.lock('icon');
    const second = await controller.lock('other');
    expect(second).toBe(false);
    expect(controller.getState().locking).toBe(true);
    resolveLock();
    await first;
    expect(controller.getState().locking).toBe(false);

    controller.dispose();
  });
});
