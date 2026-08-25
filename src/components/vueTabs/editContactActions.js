import {avatarResultPayloadToUploadPayload} from '@components/avatarPayload';

async function uploadContactAvatar({editorResult, managers, suggest, userId}) {
  const result = await editorResult.getResult();
  const payload = avatarResultPayloadToUploadPayload(
    editorResult,
    result,
    suggest ? 'suggest' : 'personal'
  );
  editorResult.animatedPreview?.remove();
  if(!payload)
    return false;
  const [file, video] = await Promise.all([payload.file(), payload.video?.()]);
  await managers.profileManager.uploadContactProfilePhoto({
    userId,
    file,
    video,
    videoStartTs: payload.videoStartTs,
    suggest: suggest || undefined,
    save: suggest ? undefined : true
  });
  return true;
}

export function createEditContactActions({managers}) {
  return {
    async confirmDelete() {
      const {default: confirmationPopup} = await import('@components/confirmationPopup');
      return confirmationPopup({
        titleLangKey: 'DeleteContact',
        descriptionLangKey: 'AreYouSureDeleteContact',
        button: {langKey: 'Delete', isDanger: true}
      }).then(() => true, () => false);
    },
    async confirmResetPhoto() {
      const {default: confirmationPopup} = await import('@components/confirmationPopup');
      return confirmationPopup({
        titleLangKey: 'UserInfo.ResetCustomPhoto',
        descriptionLangKey: 'UserInfo.ResetCustomPhotoDescription',
        button: {langKey: 'Reset', isDanger: true}
      }).then(() => true, () => false);
    },
    notify(langPackKey, langPackArguments) {
      void import('@components/toast').then(({toastNew}) => toastNew({langPackKey, langPackArguments}));
    },
    async pickPhoto(options) {
      const {getFileAndOpenEditor} = await import('@helpers/getFileAndOpenEditor');
      getFileAndOpenEditor({
        isEditingForAvatar: true,
        acceptMediaTypes: ['photo', 'video'],
        onFinish: ({editorResult}) => {
          options.onStart?.();
          void uploadContactAvatar({
            editorResult,
            managers,
            suggest: options.suggest,
            userId: options.userId
          }).then((uploaded) => {
            if(uploaded)
              options.onUploaded?.();
          }, options.onError).finally(options.onFinish);
        }
      });
    },
    async suggestBirthday({peerId, userId}) {
      const {default: showBirthdayPopup, suggestUserBirthday} = await import('@components/popups/birthday');
      return showBirthdayPopup({
        suggestForPeer: peerId,
        onSave: (birthday) => suggestUserBirthday(userId, birthday)
      });
    }
  };
}
