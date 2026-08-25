import {mountConversationUserProfileE2E} from '@components/chat/conversationUserProfileE2eHarness';

export function mountUserProfileDialogE2E() {
  const conversationHarness = mountConversationUserProfileE2E();

  window.__userProfileDialogE2E = {
    destroy: async() => {
      await conversationHarness.destroy();
      delete window.__userProfileDialogE2E;
    },
    getState: conversationHarness.getState,
    open: conversationHarness.openProfileDirectly
  };

  return window.__userProfileDialogE2E;
}
