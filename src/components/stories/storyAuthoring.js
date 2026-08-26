import {getFileAndOpenEditor} from '@helpers/getFileAndOpenEditor';
import rootScope from '@lib/rootScope';

const DEFAULT_PRIVACY_RULES = [{_: 'inputPrivacyValueAllowAll'}];

// The existing media editor owns crop/adjustments; this adapter only publishes its result as a story.
export function openStoryAuthoring(options = {}) {
  const managers = options.managers || rootScope.managers;
  const peerId = options.peerId || rootScope.myId;
  let publishing = false;
  return new Promise((resolve, reject) => {
    getFileAndOpenEditor({
      acceptMediaTypes: ['photo', 'video'],
      canImageResultInGIF: false,
      managers,
      onFinish: async({editorResult, originalFile}) => {
        publishing = true;
        try {
          const result = await editorResult.getResult();
          const blob = result?.blob || originalFile;
          const file = blob instanceof File ? blob : new File([blob], originalFile.name, {
            type: blob.type || originalFile.type
          });
          const isVideo = !!editorResult.isVideo;
          const sent = await managers.appStoriesManager.sendStory({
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
            privacyRules: options.privacyRules || DEFAULT_PRIVACY_RULES,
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
