import confirmationPopup from '@components/confirmationPopup';
import {avatarResultPayloadToUploadPayload} from '@components/avatarPayload';
import {toastNew} from '@components/toast';
import {getFileAndOpenEditor} from '@helpers/getFileAndOpenEditor';

export function pickEditBotAvatar({onError, onSelected}) {
  getFileAndOpenEditor({
    isEditingForAvatar: true,
    acceptMediaTypes: ['photo', 'video'],
    onFinish: async({editorResult}) => {
      try {
        const resultPayload = await editorResult.getResult();
        const uploadAvatar = avatarResultPayloadToUploadPayload(editorResult, resultPayload);
        editorResult.animatedPreview?.remove();
        if(!uploadAvatar) return;

        onSelected({
          previewBlob: editorResult.isVideo ? resultPayload.thumb.blob : resultPayload.blob,
          uploadAvatar
        });
      } catch(error) {
        editorResult.animatedPreview?.remove();
        onError(error);
      }
    }
  });
}

export function createEditBotActions(navigation) {
  return {
    confirm: (options) => confirmationPopup(options),
    notify: (langPackKey) => toastNew({langPackKey}),
    openAddCommunity: navigation.openAddCommunity,
    openBotFather: (link, anchor) => {
      if(link.onclick) return window[link.onclick]?.(anchor);
      return anchor.ownerDocument.defaultView.open(link.url, '_blank', 'noopener');
    },
    openCommunity: navigation.openCommunity,
    pickAvatar: pickEditBotAvatar
  };
}
