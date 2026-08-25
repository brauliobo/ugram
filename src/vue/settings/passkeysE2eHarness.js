import {mountVue} from '@/vue';
import PasskeysTab from '@components/vueTabs/PasskeysTab.vue';
import {createPasskeysController} from '@components/vueTabs/passkeysController';

const passkey = (id, name) => ({_: 'passkey', id, name, date: 1700000000, last_usage_date: 0});
const credential = {
  toJSON: () => ({
    id: 'fixture-credential',
    rawId: 'fixture-raw',
    response: {clientDataJSON: btoa('{}'), attestationObject: btoa('fixture')}
  })
};

export function mountPasskeysE2E() {
  const host = document.createElement('div');
  host.className = 'passkeys-e2e-host';
  document.body.append(host);
  const calls = [];
  const controller = createPasskeysController({
    accountManager: {
      async getPasskeys() {
        calls.push('load');
        return {passkeys: [passkey('laptop', 'Laptop key')]};
      },
      async initPasskeyRegistration() {
        calls.push('init');
        return {options: {data: '{}'}};
      },
      async registerPasskey() {
        calls.push('register');
        return passkey('phone', 'Phone key');
      },
      async deletePasskey(id) {
        calls.push(`delete:${id}`);
        return true;
      }
    },
    createCredential: async () => {
      calls.push('credential');
      return credential;
    },
    getMaxPasskeys: async () => 3
  });
  const mount = mountVue({
    component: PasskeysTab,
    target: host,
    props: {controller, confirmDelete: async () => true}
  });
  const state = {
    calls,
    destroy() {
      mount.unmount();
      controller.dispose();
      host.remove();
      delete window.__passkeysVueE2E;
    }
  };
  window.__passkeysVueE2E = state;
  return state;
}
