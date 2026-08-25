import {
  COMMUNITY_TITLE_MAX_LENGTH,
  hasCommunityCreateChanges,
  saveCreatedCommunityFields,
  saveCurrentCommunityAvatar
} from '@components/communities/communityEditState';
import {createCreationSubmitState, isCreationTextValid} from '@components/vueTabs/creationFlowModel';

export function validateCommunityTitle(title) {
  return isCreationTextValid(title, COMMUNITY_TITLE_MAX_LENGTH, true);
}

export function createCommunityCreateController(options) {
  let createdCommunityId;
  let savedState;
  const state = createCreationSubmitState((error) => {
    if(options.isAlive()) {
      options.onError?.(error);
      options.notify('Error.AnError');
    }
  });

  return {
    getSnapshot: state.getSnapshot,
    subscribe: state.subscribe,
    async submit(draftSource, uploadSource) {
      const getDraft = typeof draftSource === 'function' ? draftSource : () => draftSource;
      const getUpload = typeof uploadSource === 'function' ? uploadSource : () => uploadSource;
      const initialDraft = {...getDraft()};
      const trimmedTitle = initialDraft.title.trim();
      if(state.disposed || state.submitting || !validateCommunityTitle(trimmedTitle))
        return false;
      return state.run(async() => {
        let didRequestPeerLink = false;
        if(!createdCommunityId) {
          createdCommunityId = await options.managers.appCommunitiesManager.createCommunity({
            title: trimmedTitle,
            peerId: options.peerId,
            hidden: initialDraft.visibility === 'hidden'
          });
          if(!options.isAlive())
            return false;
          savedState = {title: trimmedTitle, visibility: initialDraft.visibility};
        }
        if(!savedState || !options.isAlive())
          return false;
        const currentDraft = getDraft();
        const current = {
          title: currentDraft.title,
          visibility: currentDraft.visibility,
          mode: currentDraft.mode
        };
        await saveCreatedCommunityFields({
          current,
          saved: savedState,
          saveTitle: (title) => options.isAlive() ?
            options.managers.appChatsManager.editTitle(createdCommunityId, title) :
            Promise.resolve(),
          saveVisibility: async(visibility) => {
            if(!options.isAlive())
              return;
            const result = await options.managers.appCommunitiesManager.togglePeerLink({
              communityId: createdCommunityId,
              peerId: options.peerId,
              action: visibility
            });
            didRequestPeerLink ||= result.status === 'requested';
          },
          saveMode: (mode) => options.isAlive() ?
            options.managers.appCommunitiesManager.editDefaultBannedRightsMode(createdCommunityId, mode) :
            Promise.resolve()
        });
        if(!options.isAlive())
          return false;
        let avatarPending = currentDraft.hasAvatarPreview;
        if(avatarPending && getUpload()) {
          await saveCurrentCommunityAvatar({
            getPayload: getUpload,
            save: (upload) => options.managers.appChatsManager.editPhoto(createdCommunityId, upload),
            clear: () => avatarPending = false
          });
        }
        if(!options.isAlive())
          return false;
        if(hasCommunityCreateChanges(current, savedState) || avatarPending)
          return false;
        options.notify(didRequestPeerLink ? 'Community.RequestSent' : 'Community.Created');
        await options.openEditCommunity(createdCommunityId);
        if(options.isAlive() && options.sliceToEditChat && options.createEditCommunityTab)
          await options.sliceToEditChat(options.createEditCommunityTab(createdCommunityId));
        return true;
      });
    },
    clearError: state.clearError,
    dispose: state.dispose
  };
}
