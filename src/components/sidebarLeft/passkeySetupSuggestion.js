import PasskeySetupSuggestion from '@components/sidebarLeft/PasskeySetupSuggestion.vue';
import {mountSidebarVaporComponent} from '@components/sidebarLeft/pendingSuggestion';
import IS_WEB_AUTHN_SUPPORTED from '@environment/webAuthn';
import {usePendingSuggestions} from '@stores/promo';

const PASSKEY_SETUP_KEY = 'SETUP_PASSKEY';

export default function createPasskeySetupSuggestion(options = {}) {
  const pendingSuggestions = options.pendingSuggestions || usePendingSuggestions();
  const webAuthnSupported = options.webAuthnSupported ?? IS_WEB_AUTHN_SUPPORTED;
  return {
    available: () => webAuthnSupported && pendingSuggestions().has(PASSKEY_SETUP_KEY),
    component: () => mountSidebarVaporComponent(PasskeySetupSuggestion, {
      collapsed: options.collapsed,
      foldersSidebarSource: options.foldersSidebarSource,
      managers: options.managers,
      onOpenPasskey: options.onOpenPasskey
    })
  };
}
