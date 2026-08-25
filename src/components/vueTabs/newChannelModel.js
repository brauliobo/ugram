import {
  createCreationSubmitState,
  isCreationTextValid,
  uploadCreationAvatar
} from '@components/vueTabs/creationFlowModel';

export function validateNewChannelFields(title, about) {
  const titleValid = isCreationTextValid(title, 128, true);
  const aboutValid = isCreationTextValid(about, 255);
  return {
    titleValid,
    aboutValid,
    canSubmit: titleValid && aboutValid
  };
}

export function createNewChannelController(options) {
  const state = createCreationSubmitState(options.onError);

  return {
    getSnapshot: state.getSnapshot,
    subscribe: state.subscribe,
    async submit(submission) {
      if(state.disposed || state.submitting || !validateNewChannelFields(submission.title, submission.about).canSubmit)
        return false;
      return state.run(async() => {
        const channelId = await options.handleChannelsTooMuch(() => options.managers.createChannel({
          title: submission.title.trim(),
          about: submission.about.trim(),
          broadcast: true
        }));
        void uploadCreationAvatar(
          options.managers.editPhoto.bind(options.managers),
          channelId,
          submission.uploadAvatar,
          options.onError
        );
        await options.onCreate?.(channelId);
        if(!options.openAfter) {
          options.close();
          return true;
        }
        await options.openChannel(channelId);
        return true;
      });
    },
    clearError: state.clearError,
    dispose: state.dispose
  };
}
