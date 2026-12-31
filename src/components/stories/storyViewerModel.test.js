import {beforeEach} from 'vitest';
import {createStoryViewerController} from '@components/stories/storyViewerModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

vi.mock('@components/stories/storyMediaController', () => ({
  createStoryMediaController: vi.fn(({containerProps}) => {
    const container = document.createElement('div');
    container.className = containerProps.class;
    return {
      container,
      readyPromise: Promise.resolve(),
      dispose: vi.fn()
    };
  })
}));

function story(id, caption = '') {
  return {
    id,
    caption,
    media: {photo: {sizes: []}}
  };
}

describe('storyViewerModel', () => {
  beforeEach(() => {
    mockBackend({
      peers: {getPeer: vi.fn(async() => undefined)},
      stories: {readStories: vi.fn(async() => undefined)}
    });
  });
  it('starts at the clicked story and moves through neighboring stories', () => {
    const controller = createStoryViewerController({
      peerId: 10,
      stories: [story(1), story(2), story(3)],
      index: 1
    });

    expect(controller.getSnapshot()).toMatchObject({index: 1, total: 3, hasPrevious: true, hasNext: true});
    expect(controller.move(1)).toBe(true);
    expect(controller.getSnapshot()).toMatchObject({index: 2, hasPrevious: true, hasNext: false});
    expect(controller.move(1)).toBe(false);
    expect(controller.move(-1)).toBe(true);
    expect(controller.getSnapshot().story.id).toBe(2);
    controller.dispose();
  });

  it('exposes captions, keyboard navigation, and close behavior', () => {
    const close = vi.fn();
    const controller = createStoryViewerController({
      peerId: 10,
      stories: [story(1, {text: 'caption'}), story(2)],
      index: 0,
      onClose: close
    });
    const listener = vi.fn();
    controller.subscribe(listener);
    const event = {key: 'ArrowRight', preventDefault: vi.fn()};
    controller.handleKeydown(event);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(controller.getSnapshot()).toMatchObject({index: 1, caption: ''});
    controller.handleKeydown({key: 'Escape', preventDefault: vi.fn()});
    expect(close).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalled();
    controller.dispose();
  });

  it('cleans media and listeners when disposed', () => {
    const controller = createStoryViewerController({
      peerId: 10,
      stories: [story(1)]
    });
    const host = document.createElement('div');
    const unsubscribe = controller.subscribe(vi.fn());
    unsubscribe();
    controller.mount(host);
    controller.dispose();
    expect(host.childElementCount).toBe(0);
    expect(controller.getSnapshot().story.id).toBe(1);
  });
});
