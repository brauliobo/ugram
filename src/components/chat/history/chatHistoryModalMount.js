import ChatHistoryModal from '@components/chat/history/ChatHistoryModal.vue';
import {createChatHistoryModalController} from '@components/chat/history/chatHistoryModalController';
import {mountOverlayEditModal} from '@components/profile/editModalOverlay';

export function openChatHistoryModal({
  peerId,
  threadId,
  chat,
  downloader
} = {}) {
  return mountOverlayEditModal({
    component: ChatHistoryModal,
    owner: 'chat-history-modal',
    createProps: ({close}) => {
      const controller = createChatHistoryModalController({
        peerId,
        threadId,
        chat,
        downloader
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
