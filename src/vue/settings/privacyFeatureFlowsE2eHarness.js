import {mountVue} from '@/vue';
import AgeVerificationPopup from '@components/popups/AgeVerificationPopup.vue';
import PasskeyFeatureDetailsPopup from '@components/popups/PasskeyFeatureDetailsPopup.vue';
import {patchE2eBackend} from '@/vue/settings/e2eBackendPatch';
import ChangeLoginEmailTab from '@components/vueTabs/ChangeLoginEmailTab.vue';
import ChangeLoginEmailCodeTab from '@components/vueTabs/ChangeLoginEmailCodeTab.vue';

function createHost(name) {
  const host = document.createElement('div');
  host.className = `privacy-feature-${name}-host`;
  document.body.append(host);
  return host;
}

export function mountPrivacyFeatureFlowsE2E() {
  const calls = [];
  const mounts = [];
  const hosts = {
    age: createHost('age'),
    email: createHost('email'),
    emailCode: createHost('email-code'),
    passkey: createHost('passkey')
  };
  const tab = {
    container: hosts.email,
    close() {
      calls.push('email:expired');
    }
  };
  const accountManager = {
    async sendVerifyEmailCode(_, email) {
      calls.push(`email:send:${email}`);
    },
    async verifyEmail(_, verification) {
      calls.push(`email:verify:${verification.code}`);
    }
  };
  const navigation = {
    openCode(payload) {
      calls.push('email:code');
      const codeTab = {
        container: hosts.emailCode,
        close: tab.close
      };
      mounts.push(mountVue({
        component: ChangeLoginEmailCodeTab,
        target: hosts.emailCode,
        props: {
          tab: codeTab,
          payload,
          navigation: {
            finish(isInitialSetup) {
              calls.push(`email:finish:${isInitialSetup}`);
            }
          },
          staticVisuals: true
        }
      }));
    }
  };

  mounts.push(mountVue({
    component: AgeVerificationPopup,
    target: hosts.age,
    props: {
      country: 'GB',
      onVerify: async() => calls.push('age:verify')
    }
  }));
  const restoreBackend = patchE2eBackend({account: accountManager});
  mounts.push(mountVue({
    component: ChangeLoginEmailTab,
    target: hosts.email,
    props: {
      tab,
      payload: {isInitialSetup: false},
      navigation,
      staticVisuals: true
    }
  }));
  mounts.push(mountVue({
    component: PasskeyFeatureDetailsPopup,
    target: hosts.passkey,
    props: {
      controller: {
        async register() {
          calls.push('passkey:register');
          return {id: 'fixture'};
        }
      },
      supported: true,
      staticVisuals: true,
      onCreation: (passkey) => calls.push(`passkey:created:${passkey.id}`),
      onClose: () => calls.push('passkey:close')
    }
  }));

  const state = {
    calls,
    destroy() {
      restoreBackend();
      for(const mount of mounts.reverse()) mount.unmount();
      for(const host of Object.values(hosts)) host.remove();
      delete window.__privacyFeatureFlowsVueE2E;
    }
  };
  window.__privacyFeatureFlowsVueE2E = state;
  return state;
}
