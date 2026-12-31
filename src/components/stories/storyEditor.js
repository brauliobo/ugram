import {VueRegionMode} from '@/vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import StoryEditorPopup from '@components/stories/StoryEditorPopup.vue';
import {getStoryPrivacyRules, getStoryPrivacyType} from '@components/stories/storyPrivacy';
import backend from '@backend';

function getCaption(story) {
  return typeof story?.caption === 'string' ? story.caption : story?.caption?.text || '';
}

export function openStoryEditor(options = {}) {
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
    const result = await backend.stories.editStory({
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
      caption: options.initialCaption !== undefined ? options.initialCaption : getCaption(story),
      onSave: save,
      privacyType: options.initialPrivacyType !== undefined ? options.initialPrivacyType : getStoryPrivacyType(story)
    },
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
