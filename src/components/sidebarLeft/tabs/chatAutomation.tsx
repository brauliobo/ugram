import {onCleanup} from 'solid-js';
import {mountVue} from '@/vue';
import type {SliderSuperTab} from '@components/slider';
import ChatAutomationTabVue from '@components/vueTabs/ChatAutomationTab.vue';
import type {AppChatAutomationTab} from '@components/solidJsTabs/tabs';
import {useSuperTab} from '@components/solidJsTabs/superTabProvider';
import {createChatAutomationLegacyBridge} from '@components/vueTabs/chatAutomationBridge';

type AppChatAutomationTabType = typeof AppChatAutomationTab;

/**
 * Compatibility mount boundary for the unchanged Solid tab registry.
 * The settings UI and all behavior live in the Vue controller/SFC.
 */
export default function ChatAutomationTab() {
  const [tab] = useSuperTab<AppChatAutomationTabType>();
  const host = document.createElement('div');
  host.className = 'vue-tab-host';
  const middleware = tab.middlewareHelper.get();
  const primitives = createChatAutomationLegacyBridge({
    slider: tab.slider,
    middleware,
    managers: tab.managers
  });
  const mount = mountVue<Record<string, unknown>>({
    component: ChatAutomationTabVue,
    target: host,
    props: {
      tab: {
        header: tab.header,
        close: () => tab.close(),
        setConfirmationGuard: (guard: SliderSuperTab['isConfirmationNeededOnClose'] | undefined) => {
          tab.isConfirmationNeededOnClose = guard as typeof tab.isConfirmationNeededOnClose;
        },
        container: tab.container,
        middleware,
        slider: tab.slider
      },
      connectedBot: tab.payload.connectedBot,
      managers: {
        appBusinessManager: tab.managers.appBusinessManager,
        appUsersManager: tab.managers.appUsersManager
      },
      primitives
    }
  });
  tab.scrollable.append(host);

  onCleanup(() => {
    mount.unmount();
    host.remove();
  });

  return host;
}
