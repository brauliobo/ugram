import {mountVueRegion, VueRegionMode} from '@/vue';
import {createTopbarPlate} from '@components/chat/topbarPlate';
import appImManager from '@lib/appImManager';
import {createChatLivePlateController} from './controller';
import TopbarLive from './TopbarLive.vue';
import backend from '@backend';
import './topbarLive.scss';

export default function createChatLivePlate(topbar, chat) {
  const controller = createChatLivePlateController({eventSource: backend.events});
  const host = document.createElement('div');
  host.dataset.vueMountOwner = 'chat-live-plate';
  const plate = createTopbarPlate({
    modifier: 'live',
    height: 48,
    onVisibilityChange: () => topbar.setFloating(),
    render: () => host
  });
  const unsubscribe = controller.subscribe((snapshot) => {
    plate.setHidden(snapshot.hidden ?? true);
  });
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
      unsubscribe();
      mountHandle.unmount();
      controller.dispose();
      host.remove();
      plate.destroy();
    }
  };
}
