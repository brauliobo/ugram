import {mountVueRegion} from '@/vue';
import {NULL_PEER_ID} from '@appManagers/constants';
import {ChatType} from '@components/chat/chatType';
import {getMiddleware} from '@helpers/middleware';
import rootScope from '@lib/rootScope';
import appImManager from '@lib/appImManager';
import TopbarGroupCall from '@/vue/call/TopbarGroupCall.vue';
import {createChatGroupCallPlateController} from './controller';
import './topbarGroupCall.scss';

export default function createChatGroupCallPlate(topbar, chat, managers) {
  const middlewareHelper = getMiddleware();
  const container = document.createElement('div');
  container.className = 'pinned-container pinned-group-call hide';
  const host = document.createElement('div');
  host.dataset.vueMountOwner = 'chat-group-call-plate';
  container.append(host);
  const controller = createChatGroupCallPlateController({eventSource: rootScope, managers});
  let hidden = true;
  const unsubscribe = controller.subscribe((snapshot) => {
    if(hidden === snapshot.hidden) return;
    hidden = snapshot.hidden;
    container.classList.toggle('hide', hidden);
    topbar.setFloating();
  });
  const mountHandle = mountVueRegion({
    component: TopbarGroupCall,
    props: {
      controller,
      middleware: middlewareHelper.get(),
      onJoin: () => appImManager.joinGroupCall(chat.peerId)
    },
    target: host
  });

  return {
    container,
    destroy() {
      unsubscribe();
      controller.dispose();
      mountHandle.unmount();
      middlewareHelper.destroy();
      container.remove();
    },
    height: 48,
    isVisible: () => !hidden,
    setPeerId(next) {
      controller.setPeerId(chat.type === ChatType.Chat && !chat.threadId && !next.isUser() ? next : NULL_PEER_ID);
    }
  };
}
