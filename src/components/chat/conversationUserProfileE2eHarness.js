import PopupElement from '@components/popups';
import {routeInConversationSenderAvatar} from '@components/chat/userProfileRouting';

class ConversationUserProfileE2ePopup extends PopupElement {
  constructor() {
    super('popup-peer popup-user-profile', {
      body: true,
      closable: true,
      overlayClosable: true,
      scrollable: true
    });

    this.container.classList.add('profile-container');

    const profileContent = document.createElement('div');
    profileContent.className = 'profile-content';
    profileContent.dataset.testid = 'profile-content';
    profileContent.style.minHeight = '75rem';
    profileContent.append('Deterministic profile content');
    this.scrollable.append(profileContent);
  }
}

export function mountConversationUserProfileE2E() {
  const host = document.createElement('main');
  host.className = 'conversation-user-profile-e2e-host';

  const messageAvatar = document.createElement('button');
  messageAvatar.type = 'button';
  messageAvatar.dataset.testid = 'message-sender-avatar';
  messageAvatar.textContent = 'Message sender';

  const chatListRow = document.createElement('button');
  chatListRow.type = 'button';
  chatListRow.dataset.testid = 'chat-list-row';
  chatListRow.textContent = 'Chat list user';

  host.append(messageAvatar, chatListRow);
  document.body.append(host);

  const state = {
    conversationNavigations: 0,
    profileRoutes: 0
  };
  const userPeerId = {
    isUser: () => true
  };

  const openProfile = () => {
    state.profileRoutes++;
    PopupElement.getPopups(ConversationUserProfileE2ePopup).forEach((popup) => popup.forceHide());
    PopupElement.createPopup(ConversationUserProfileE2ePopup).show(false);
  };
  const openConversation = () => {
    state.conversationNavigations++;
  };

  messageAvatar.addEventListener('click', () => {
    routeInConversationSenderAvatar({
      peerId: userPeerId,
      isMobile: false,
      openConversation,
      openProfile,
      showHiddenAccount: () => undefined
    });
  });
  chatListRow.addEventListener('click', openConversation);

  window.__conversationUserProfileE2E = {
    getState: () => ({...state}),
    destroy: () => {
      PopupElement.getPopups(ConversationUserProfileE2ePopup).forEach((popup) => popup.forceHide());
      host.remove();
      delete window.__conversationUserProfileE2E;
    }
  };

  return window.__conversationUserProfileE2E;
}
