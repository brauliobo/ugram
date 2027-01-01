import {
  createCreationSubmitState,
  isCreationTextValid,
  uploadCreationAvatar
} from '@components/vueTabs/creationFlowModel';
import backend from '@backend';

export function validateNewGroupFields(title, isGeoChat, address, latitude, longitude) {
  const titleValid = isCreationTextValid(title, 128, true);
  const locationValid = !isGeoChat || !!address?.trim() && latitude !== undefined && longitude !== undefined;
  return {
    titleValid,
    locationValid,
    canSubmit: titleValid && locationValid
  };
}

export function createNewGroupController(options) {
  const state = createCreationSubmitState(options.onError);

  return {
    subscribe: state.subscribe,
    async submit(submission) {
      if(state.disposed || state.submitting)
        return false;
      const validation = validateNewGroupFields(
        submission.title,
        submission.isGeoChat,
        submission.address,
        submission.latitude,
        submission.longitude
      );
      if(!validation.canSubmit)
        return false;
      return state.run(async() => {
        const title = submission.title.trim();
        const {memberIds} = submission;
        let result;
        if(submission.isGeoChat || submission.asChannel) {
          const location = submission.isGeoChat ? {
            geoPoint: backend.model.input.geoPoint({
              lat: submission.latitude,
              long: submission.longitude
            }),
            address: submission.address.trim()
          } : undefined;
          const chatId = await options.handleChannelsTooMuch(() => backend.channels.create({
            title,
            about: '',
            megagroup: true,
            ...location
          }));
          const peerId = chatId.toPeerId(true);
          const missingInvitees = memberIds.length ? await backend.chats.addMembers({peerId, memberIds}) : [];
          result = {peerId, missingInvitees};
        } else {
          result = await backend.chats.create({title, memberIds});
        }
        const {peerId, missingInvitees} = result;
        void uploadCreationAvatar(backend.chats.editPhoto, peerId, submission.uploadAvatar, options.onError);
        await options.onCreate?.(peerId);
        options.close();
        if(options.openAfter)
          await options.navigation.openChat(peerId);
        await options.handleMissingInvitees(peerId, missingInvitees);
        return true;
      });
    },
    clearError: state.clearError,
    dispose: state.dispose
  };
}
