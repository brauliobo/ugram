import {NULL_PEER_ID} from '@backend/constants';
import {mountVueRegion, VueRegionMode} from '@/vue';
import {getMiddleware} from '@helpers/middleware';
import ChatAutomationPlate from '@/vue/chat/ChatAutomationPlate.vue';
import {createChatAutomationPlateController} from '@components/chat/chatAutomationPlateModel';

export default function createChatAutomationPlate(topbar, chat) {
  const middlewareHelper = getMiddleware();
  const controller = createChatAutomationPlateController({
    navigation: {
      openUrl: (url) => chat.appImManager.openUrl(url, true)
    },
    onVisibilityChange: () => topbar.setFloating()
  });
  const host = document.createElement('div');
  const mount = mountVueRegion({
    component: ChatAutomationPlate,
    target: host,
    mode: VueRegionMode.PURE_VAPOR,
    props: {
      controller,
      middleware: middlewareHelper.get()
    }
  });
  const container = host.firstElementChild;

  return {
    container,
    height: 52,
    hidden: () => controller.getSnapshot().hidden,
    setHidden: (hidden) => hidden && controller.unset(),
    isVisible: () => !controller.getSnapshot().hidden,
    set: (peerId, settings) => controller.set(peerId, settings),
    unset: () => controller.unset(),
    handleConnectedBotUpdate(botId) {
      const openPeerId = chat.peerId === NULL_PEER_ID ? undefined : chat.peerId;
      controller.handleConnectedBotUpdate(botId, openPeerId);
    },
    destroy() {
      controller.dispose();
      mount.unmount();
      middlewareHelper.destroy();
      host.remove();
    }
  };
}
