import {mountVueRegion, VueRegionMode} from '@/vue';
import {getMiddleware} from '@helpers/middleware';
import ChatAutomationPlate from '@/vue/chat/ChatAutomationPlate.vue';
import {createChatAutomationPlateController} from '@components/chat/chatAutomationPlateModel';

export default function createChatAutomationPlate(topbar, chat, managers) {
  const middlewareHelper = getMiddleware();
  const controller = createChatAutomationPlateController({
    managers,
    navigation: {
      openUrl: (url) => chat.appImManager.openUrl(url, true)
    },
    onVisibilityChange: () => topbar.setFloating()
  });
  const host = document.createElement('div');
  const mount = mountVueRegion({
    component: ChatAutomationPlate,
    target: host,
    mode: VueRegionMode.VAPOR_WITH_VDOM,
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
    handleConnectedBotUpdate: (botId) => controller.handleConnectedBotUpdate(botId, chat.peerId),
    destroy() {
      controller.dispose();
      mount.unmount();
      middlewareHelper.destroy();
      host.remove();
    }
  };
}
