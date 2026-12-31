import {createApp, h} from 'vue';
import {describe, expect, it, vi} from 'vitest';
import {createPasskeysController} from '@components/vueTabs/passkeysController';
import usePasskeys from '@/vue/composables/usePasskeys';
import {mockBackend} from '@/tests/helpers/mockBackend';

const passkey = (id, name = id) => ({_: 'passkey', id, name, date: 1, last_usage_date: 0});
const credential = {
  toJSON: () => ({
    id: 'credential',
    rawId: 'raw',
    response: {clientDataJSON: btoa('{}'), attestationObject: btoa('attestation')}
  })
};
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return {promise, reject, resolve};
};

describe('passkeys controller', () => {
  it('loads, registers, updates, and deletes in service completion order', async() => {
    const calls = [];
    mockBackend({
      account: {
        getPasskeys: vi.fn(async() => ({passkeys: [passkey('one')]})),
        initPasskeyRegistration: vi.fn(async() => {
          calls.push('init');
          return {options: {data: '{}'}};
        }),
        registerPasskey: vi.fn(async() => {
          calls.push('register');
          return passkey('two');
        }),
        deletePasskey: vi.fn(async(id) => {
          calls.push(`delete:${id}`);
          return true;
        })
      }
    });
    const controller = createPasskeysController({
      createCredential: async() => {
        calls.push('credential');
        return credential;
      },
      getMaxPasskeys: async() => 3
    });
    await controller.load();
    expect(controller.getSnapshot()).toMatchObject({loaded: true, maxPasskeys: 3, passkeys: [passkey('one')]});
    await controller.register();
    controller.update(passkey('two', 'updated'));
    await controller.delete('one');
    expect(calls).toEqual(['init', 'credential', 'register', 'delete:one']);
    expect(controller.getSnapshot().passkeys).toEqual([passkey('two', 'updated')]);
  });

  it('ignores stale loads, deduplicates deletes, and preserves the latest error', async() => {
    const load = deferred();
    const deletion = deferred();
    const deletePasskey = vi.fn(() => deletion.promise);
    mockBackend({
      account: {
        getPasskeys: () => load.promise,
        initPasskeyRegistration: async() => ({options: {data: '{}'}}),
        registerPasskey: async() => {
          throw new Error('register failed');
        },
        deletePasskey
      }
    });
    const controller = createPasskeysController({createCredential: async() => credential});
    const loading = controller.load();
    controller.update(passkey('local'));
    load.resolve({passkeys: [passkey('stale')]});
    await loading;
    expect(controller.getSnapshot().passkeys).toEqual([passkey('local')]);
    await expect(controller.register()).rejects.toThrow('register failed');
    expect(controller.getSnapshot().error.message).toBe('register failed');
    const first = controller.delete('local');
    const second = controller.delete('local');
    expect(first).toBe(second);
    expect(deletePasskey).toHaveBeenCalledTimes(1);
    deletion.resolve(true);
    await first;
    expect(controller.getSnapshot().passkeys).toEqual([]);
  });

  it('does not publish async results after disposal', async() => {
    const load = deferred();
    const listener = vi.fn();
    mockBackend({
      account: {getPasskeys: () => load.promise}
    });
    const controller = createPasskeysController({
      getMaxPasskeys: async() => 5
    });
    controller.subscribe(listener);
    const loading = controller.load();
    controller.dispose();
    load.resolve({passkeys: [passkey('late')]});
    await loading;
    expect(controller.getSnapshot().passkeys).toEqual([]);
  });
});

describe('usePasskeys', () => {
  it('unsubscribes and disposes owned controllers when Vue unmounts', () => {
    const unsubscribe = vi.fn();
    const dispose = vi.fn();
    const controller = {
      getSnapshot: () => ({passkeys: []}),
      subscribe: () => unsubscribe,
      dispose
    };
    const host = document.createElement('div');
    const app = createApp({
      setup() {
        usePasskeys(controller, {dispose: true});
        return () => h('div');
      }
    });
    app.mount(host);
    app.unmount();
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(dispose).toHaveBeenCalledOnce();
  });
});
