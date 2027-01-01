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
    getSnapshot: state.getSnapshot,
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
        const userIds = submission.userIds;
        let result;
        if(submission.isGeoChat) {
          const chatId = await options.handleChannelsTooMuch(() => backend.channels.create({
            title,
            about: '',
            geo_point: backend.model.input.geoPoint({
              lat: submission.latitude,
              long: submission.longitude
            }),
            address: submission.address.trim(),
            megagroup: true
          }));
          const missingInvitees = userIds.length ?
            await backend.chats.inviteToChannel(chatId, userIds.map((userId) => userId.toPeerId(false))) :
            [];
          result = {chatId, missingInvitees};
        } else if(submission.asChannel) {
          const chatId = await options.handleChannelsTooMuch(() => backend.channels.create({
            megagroup: true,
            title,
            about: ''
          }));
          const missingInvitees = userIds.length ?
            await backend.chats.inviteToChannel(chatId, userIds.map((userId) => userId.toPeerId(false))) :
            [];
          result = {chatId, missingInvitees};
        } else {
          result = await backend.chats.create(title, userIds);
        }
        void uploadCreationAvatar(
          (chatId, inputFile) => backend.chats.editPhoto(chatId.toPeerId(true), inputFile),
          result.chatId,
          submission.uploadAvatar,
          options.onError
        );
        await options.onCreate?.(result.chatId);
        options.close();
        if(options.openAfter)
          await options.navigation?.openChat(result.chatId);
        await options.handleMissingInvitees(result.chatId, result.missingInvitees || []);
        return true;
      });
    },
    clearError: state.clearError,
    dispose: state.dispose
  };
}
