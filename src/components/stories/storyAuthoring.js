import {getFileAndOpenEditor} from '@helpers/getFileAndOpenEditor';
import backend from '@backend';
import {PrivacyRuleInputKind} from '@backend/model';

// The existing media editor owns crop/adjustments; this adapter only publishes its result as a story.
export function openStoryAuthoring(options = {}) {
  const peerId = options.peerId || backend.session.peekMyId();
  let publishing = false;
  return new Promise((resolve, reject) => {
    getFileAndOpenEditor({
      acceptMediaTypes: ['photo', 'video'],
      canImageResultInGIF: false,
      dontCreatePreview: true,
      onFinish: async({editorResult, originalFile}) => {
        publishing = true;
        try {
          const result = await editorResult.getResult();
          const blob = result?.blob || originalFile;
          const file = blob instanceof File ? blob : new File([blob], originalFile.name, {
            type: blob.type || originalFile.type
          });
          const isVideo = !!editorResult.isVideo;
          const sent = await backend.stories.sendStory({
            albums: options.albums,
            attachType: isVideo ? 'video' : 'photo',
            caption: options.caption,
            entities: options.entities,
            file,
            duration: editorResult.videoDuration,
            height: editorResult.height,
            isAnimated: false,
            noForwards: options.noForwards,
            period: options.period,
            peerId,
            pinned: options.pinned === undefined ? true : options.pinned,
            privacyRules: options.privacyRules || [backend.model.input.privacyRule(PrivacyRuleInputKind.ALLOW_ALL)],
            thumb: result?.thumb,
            width: editorResult.width
          });
          options.onSent?.(sent);
          resolve(sent);
        }
        catch(error) {
          options.onError?.(error);
          reject(error);
        }
      },
      onClose: () => {
        if(!publishing)
          resolve(undefined);
      }
    }).then((editor) => {
      // A cancelled picker never opens the editor, so settle the caller's busy state.
      if(!editor)
        resolve(undefined);
    }, reject);
  });
}
