import ChatHistoryModal from '@components/chat/history/ChatHistoryModal.vue';
import {createChatHistoryModalController} from '@components/chat/history/chatHistoryModalController';
import {mountOverlayEditModal} from '@components/profile/editModalOverlay';
import rootScope from '@lib/rootScope';

export function openChatHistoryModal({
  peerId,
  threadId,
  chat,
  managers = rootScope.managers,
  downloader,
  deps
} = {}) {
  return mountOverlayEditModal({
    component: ChatHistoryModal,
    owner: 'chat-history-modal',
    createProps: ({close}) => {
      const controller = createChatHistoryModalController({
        peerId,
        threadId,
        chat,
        managers,
        downloader,
        deps
      });
      void controller.load();
      return {
        controller,
        onClose: () => {
          controller.dispose();
          close();
        }
      };
    }
  });
}

export default openChatHistoryModal;
