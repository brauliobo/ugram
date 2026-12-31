import {describe, expect, it, vi} from 'vitest';
import {openStoryAuthoring} from '@components/stories/storyAuthoring';
import {mockBackend} from '@/tests/helpers/mockBackend';

const getFileAndOpenEditor = vi.hoisted(() => vi.fn());

vi.mock('@helpers/getFileAndOpenEditor', () => ({getFileAndOpenEditor}));

describe('story authoring adapter', () => {
  it('publishes the media editor result through the stories manager', async() => {
    const sendStory = vi.fn().mockResolvedValue({_: 'updates'});
    const managers = ((__m) => { mockBackend({stories: {...__m.appStoriesManager, ...(__m.appStoriesManager?.report ? {reportStory: __m.appStoriesManager.report} : {}), ...(__m.appStoriesManager?.togglePinned ? {togglePinnedStory: __m.appStoriesManager.togglePinned} : {}), ...(__m.appStoriesManager?.togglePinnedToTop ? {toggleStoryPinnedToTop: __m.appStoriesManager.togglePinnedToTop} : {})}}); return __m; })({appStoriesManager: {sendStory}});
    const file = new File(['source'], 'story.jpg', {type: 'image/jpeg'});
    const blob = new Blob(['edited'], {type: 'image/jpeg'});
    getFileAndOpenEditor.mockImplementationOnce(async(options) => {
      await options.onFinish({
        editorResult: {getResult: async() => ({blob}), isVideo: false},
        originalFile: file
      });
      return {close: vi.fn()};
    });

    await expect(openStoryAuthoring({managers, peerId: 10})).resolves.toEqual({_: 'updates'});
    expect(sendStory).toHaveBeenCalledWith(expect.objectContaining({
      attachType: 'photo',
      file: expect.any(File),
      peerId: 10,
      pinned: true,
      privacyRules: [{_: 'inputPrivacyValueAllowAll'}]
    }));
  });

  it('settles when the picker is cancelled', async() => {
    getFileAndOpenEditor.mockResolvedValueOnce(undefined);
    await expect(openStoryAuthoring({managers: ((__m) => { mockBackend({stories: {...__m.appStoriesManager, ...(__m.appStoriesManager?.report ? {reportStory: __m.appStoriesManager.report} : {}), ...(__m.appStoriesManager?.togglePinned ? {togglePinnedStory: __m.appStoriesManager.togglePinned} : {}), ...(__m.appStoriesManager?.togglePinnedToTop ? {toggleStoryPinnedToTop: __m.appStoriesManager.togglePinnedToTop} : {})}}); return __m; })({appStoriesManager: {sendStory: vi.fn()}})})).resolves.toBeUndefined();
  });

  it('settles when the editor is cancelled', async() => {
    getFileAndOpenEditor.mockImplementationOnce(async(options) => {
      options.onClose();
      return {close: vi.fn()};
    });
    await expect(openStoryAuthoring({managers: ((__m) => { mockBackend({stories: {...__m.appStoriesManager, ...(__m.appStoriesManager?.report ? {reportStory: __m.appStoriesManager.report} : {}), ...(__m.appStoriesManager?.togglePinned ? {togglePinnedStory: __m.appStoriesManager.togglePinned} : {}), ...(__m.appStoriesManager?.togglePinnedToTop ? {toggleStoryPinnedToTop: __m.appStoriesManager.togglePinnedToTop} : {})}}); return __m; })({appStoriesManager: {sendStory: vi.fn()}})})).resolves.toBeUndefined();
  });
});
