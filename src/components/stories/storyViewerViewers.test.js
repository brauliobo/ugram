import {describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import {createStoryViewerController} from '@components/stories/storyViewerModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

vi.mock('@components/stories/storyMediaController', () => ({
  createStoryMediaController: vi.fn(({containerProps}) => ({
    container: Object.assign(document.createElement('div'), {className: containerProps.class}),
    readyPromise: Promise.resolve(),
    dispose: vi.fn()
  }))
}));

describe('story viewer viewers entrypoint', () => {
  it('loads the owner viewer list lazily through the stories service', async() => {
    const getStoryViewsList = vi.fn().mockResolvedValue({
      count: 1,
      views: [{_: 'storyView', user_id: 20, date: 1}],
      nextOffset: undefined
    });
    mockBackend({
      stories: {getStoryViewsList},
      peers: {getPeer: vi.fn().mockResolvedValue({_: 'user', first_name: 'Viewer'})}
    });
    const controller = createStoryViewerController({
      peerId: (10).toPeerId(false),
      stories: [{id: 7, pFlags: {out: true}, media: {photo: {sizes: []}}}]
    });

    expect(controller.getSnapshot().canViewers).toBe(true);
    expect(controller.toggleViewers()).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(getStoryViewsList).toHaveBeenCalledWith((10).toPeerId(false), 7, 50, '', undefined, undefined, true, false);
    expect(controller.getSnapshot().viewers).toEqual([expect.objectContaining({title: 'Viewer'})]);
    controller.dispose();
  });

  it('loads reactions lazily through the stories service', async() => {
    const getStoryReactionsList = vi.fn().mockResolvedValue({
      count: 1,
      reactions: [{user_id: 20, reaction: {emoticon: '❤️'}, date: 1}],
      nextOffset: undefined
    });
    mockBackend({
      stories: {getStoryReactionsList},
      peers: {getPeer: vi.fn().mockResolvedValue({_: 'user', first_name: 'Reactor'})}
    });
    const controller = createStoryViewerController({
      peerId: (10).toPeerId(false),
      stories: [{id: 7, pFlags: {out: true}, media: {photo: {sizes: []}}}]
    });

    expect(controller.toggleReactions()).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(getStoryReactionsList).toHaveBeenCalledWith((10).toPeerId(false), 7, 50, undefined, '', false);
    expect(controller.getSnapshot().reactions).toEqual([expect.objectContaining({title: 'Reactor'})]);
    controller.dispose();
  });

  it('updates the active caption after an edit', async() => {
    const onEdit = vi.fn().mockResolvedValue({caption: 'updated', privacyRules: []});
    const controller = createStoryViewerController({
      stories: [{id: 7, pFlags: {out: true}, caption: 'before', media: {photo: {sizes: []}}}],
      onEdit
    });

    expect(controller.edit()).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({id: 7}));
    expect(controller.getSnapshot().caption).toBe('updated');
    controller.dispose();
  });

  it('stores edited caption and privacy as UI-owned state without mutating frozen stories', async() => {
    const onEdit = vi.fn().mockResolvedValue({caption: 'updated', privacyType: 'contacts', privacyRules: []});
    const rawStory = Object.freeze({
      id: 7,
      pFlags: Object.freeze({out: true, public: true}),
      caption: 'before',
      media: {photo: {sizes: []}}
    });
    const controller = createStoryViewerController({
      stories: [rawStory],
      onEdit
    });

    expect(controller.edit()).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(controller.getSnapshot().caption).toBe('updated');
    expect(rawStory.caption).toBe('before');
    expect(controller.edit()).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onEdit).toHaveBeenLastCalledWith(rawStory, {caption: 'updated', privacyType: 'contacts'});
    controller.dispose();
  });
});
