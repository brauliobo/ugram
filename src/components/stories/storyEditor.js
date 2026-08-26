import {VueRegionMode} from '@/vue';
import rootScope from '@lib/rootScope';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import StoryEditorPopup from '@components/stories/StoryEditorPopup.vue';
import {getStoryPrivacyRules, getStoryPrivacyType} from '@components/stories/storyPrivacy';

function getCaption(story) {
  return typeof story?.caption === 'string' ? story.caption : story?.caption?.text || '';
}

export function openStoryEditor(options = {}) {
  const managers = options.managers || rootScope.managers;
  const story = options.story || {};
  let settled = false;
  let popup;
  const finish = (result) => {
    if(settled)
      return;
    settled = true;
    options.onSaved?.(result);
    popup?.hide();
  };
  const save = async({caption, privacyType}) => {
    const result = await managers.appStoriesManager.editStory({
      peerId: options.peerId,
      id: story.id,
      caption,
      entities: story.entities,
      privacyRules: getStoryPrivacyRules(privacyType)
    });
    const saved = {caption, privacyType, privacyRules: getStoryPrivacyRules(privacyType), result};
    finish(saved);
    return saved;
  };
  popup = createVuePopup({
    className: 'popup-story-editor',
    closable: true,
    layoutComponent: StoryEditorPopup,
    layoutProps: {
      caption: getCaption(story),
      onSave: save,
      privacyType: getStoryPrivacyType(story)
    },
    managers,
    mode: VueRegionMode.PURE_VAPOR,
    overlayClosable: true,
    showAvatar: false,
    testId: 'story-editor-popup'
  });
  popup.addEventListener('close', () => {
    if(!settled)
      settled = true;
  });
  popup.show();
  return popup;
}
