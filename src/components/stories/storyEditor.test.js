import {describe, expect, it, vi} from 'vitest';

const createVuePopup = vi.hoisted(() => vi.fn((options) => ({
  addEventListener: vi.fn(),
  hide: vi.fn(),
  layoutProps: options.layoutProps,
  show: vi.fn()
})));

vi.mock('@/vue', () => ({VueRegionMode: {PURE_VAPOR: 'PURE_VAPOR'}}));
vi.mock('@components/popups/vuePopupLifecycle', () => ({createVuePopup}));
vi.mock('@components/stories/StoryEditorPopup.vue', () => ({default: {}}));

import {openStoryEditor} from '@components/stories/storyEditor';
import {mockBackend} from '@/tests/helpers/mockBackend';

describe('story editor adapter', () => {
  it('saves caption and privacy through the stories service', async() => {
    const editStory = vi.fn().mockResolvedValue({_: 'updates'});
    mockBackend({stories: {editStory}});
    const onSaved = vi.fn();
    const popup = openStoryEditor({
      onSaved,
      peerId: 10,
      story: {caption: 'before', id: 7, pFlags: {contacts: true}}
    });

    const {onSave} = createVuePopup.mock.calls[0][0].layoutProps;
    await expect(onSave({caption: 'after', privacyType: 'contacts'})).resolves.toEqual(expect.objectContaining({caption: 'after'}));
    expect(editStory).toHaveBeenCalledWith(expect.objectContaining({
      caption: 'after',
      id: 7,
      peerId: 10,
      privacyRules: [{_: 'inputPrivacyValueAllowContacts'}]
    }));
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({privacyType: 'contacts'}));
    expect(popup.hide).toHaveBeenCalled();
  });
});
