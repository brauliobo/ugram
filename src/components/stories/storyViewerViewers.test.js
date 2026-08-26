import {describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import {createStoryViewerController} from '@components/stories/storyViewerModel';

vi.mock('@components/stories/storyMediaController', () => ({
  createStoryMediaController: vi.fn(({containerProps}) => ({
    container: Object.assign(document.createElement('div'), {className: containerProps.class}),
    readyPromise: Promise.resolve(),
    dispose: vi.fn()
  }))
}));

describe('story viewer viewers entrypoint', () => {
  it('loads the owner viewer list lazily through the stories manager', async() => {
    const getStoryViewsList = vi.fn().mockResolvedValue({
      count: 1,
      views: [{_: 'storyView', user_id: 20, date: 1}],
      nextOffset: undefined
    });
    const controller = createStoryViewerController({
      peerId: (10).toPeerId(false),
      stories: [{id: 7, pFlags: {out: true}, media: {photo: {sizes: []}}}],
      managers: {
        appStoriesManager: {getStoryViewsList},
        appPeersManager: {getPeer: vi.fn().mockResolvedValue({_: 'user', first_name: 'Viewer'})}
      }
    });

    expect(controller.getSnapshot().canViewers).toBe(true);
    expect(controller.toggleViewers()).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(getStoryViewsList).toHaveBeenCalledWith((10).toPeerId(false), 7, 50, '', undefined, undefined, true, false);
    expect(controller.getSnapshot().viewers).toEqual([expect.objectContaining({title: 'Viewer'})]);
    controller.dispose();
  });
});
