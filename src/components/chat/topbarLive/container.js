import {mountVueRegion, VueRegionMode} from '@/vue';
import {createTopbarPlate} from '@components/chat/topbarPlate';
import appImManager from '@lib/appImManager';
import rootScope from '@lib/rootScope';
import {createChatLivePlateController} from './controller';
import TopbarLive from './TopbarLive.vue';
import './topbarLive.scss';

export default function createChatLivePlate(topbar, chat, managers) {
  const controller = createChatLivePlateController({eventSource: rootScope, managers});
  const plate = createTopbarPlate({
    modifier: 'live',
    height: 48,
    onVisibilityChange: () => topbar.setFloating()
  });
  const host = document.createElement('div');
  host.dataset.vueMountOwner = 'chat-live-plate';
  plate.container.append(host);
  const mountHandle = mountVueRegion({
    component: TopbarLive,
    target: host,
    mode: VueRegionMode.PURE_VAPOR,
    props: {
      controller,
      onJoin: () => appImManager.joinLiveStream(chat.peerId)
    }
  });

  return {
    ...plate,
    setPeerId(nextPeerId) {
      controller.setPeerId(nextPeerId);
    },
    destroy() {
      mountHandle.unmount();
      controller.dispose();
      host.remove();
      plate.destroy();
    }
  };
}
