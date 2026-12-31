import {describe, expect, it, vi} from 'vitest';
import {openStoryAuthoring} from '@components/stories/storyAuthoring';
import {mockBackend} from '@/tests/helpers/mockBackend';

const getFileAndOpenEditor = vi.hoisted(() => vi.fn());

vi.mock('@helpers/getFileAndOpenEditor', () => ({getFileAndOpenEditor}));

describe('story authoring adapter', () => {
  it('publishes the media editor result through the stories service', async() => {
    const sendStory = vi.fn().mockResolvedValue({_: 'updates'});
    mockBackend({stories: {sendStory}});
    const file = new File(['source'], 'story.jpg', {type: 'image/jpeg'});
    const blob = new Blob(['edited'], {type: 'image/jpeg'});
    getFileAndOpenEditor.mockImplementationOnce(async(options) => {
      await options.onFinish({
        editorResult: {getResult: async() => ({blob}), isVideo: false},
        originalFile: file
      });
      return {close: vi.fn()};
    });

    await expect(openStoryAuthoring({peerId: 10})).resolves.toEqual({_: 'updates'});
    expect(sendStory).toHaveBeenCalledWith(expect.objectContaining({
      attachType: 'photo',
      file: expect.any(File),
      peerId: 10,
      pinned: true,
      privacyRules: [{_: 'inputPrivacyValueAllowAll'}]
    }));
  });

  it('settles when the picker is cancelled', async() => {
    mockBackend({stories: {sendStory: vi.fn()}});
    getFileAndOpenEditor.mockResolvedValueOnce(undefined);
    await expect(openStoryAuthoring()).resolves.toBeUndefined();
  });

  it('settles when the editor is cancelled', async() => {
    mockBackend({stories: {sendStory: vi.fn()}});
    getFileAndOpenEditor.mockImplementationOnce(async(options) => {
      options.onClose();
      return {close: vi.fn()};
    });
    await expect(openStoryAuthoring()).resolves.toBeUndefined();
  });
});
