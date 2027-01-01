import {VueRegionMode} from '@/vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import StoryResults from '@components/stories/StoryResults.vue';
import {createStoriesViewer} from '@components/stories/viewer';
import {i18n} from '@lib/langPack';
import backend from '@backend';

export function searchStories({hashtag, place}) {
  const popup = createVuePopup({
    title: hashtag ? '#' + hashtag : place.title || i18n('StoryViewLocation').textContent,
    testId: 'story-search',
    closable: true,
    mode: VueRegionMode.PURE_VAPOR,
    bodyComponent: StoryResults,
    bodyProps: {
      load: offset => backend.stories.searchPublic({hashtag, place: place?.reference, offset}),
      open({peerId, story}) {
        popup.forceHide();
        createStoriesViewer({peerId, stories: [story]});
      }
    }
  });
  popup.show();
}
