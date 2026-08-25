import {createSolidCompatibilityAccessor, registerSolidCompatibilityCleanup, unwrapSolidCompatibility} from '@lib/solidjs/compatibilityBoundary';
import {createStoryMediaController} from '@components/stories/storyMediaController';

export const wrapStoryMedia = (props) => {
  const controller = createStoryMediaController({
    ...props,
    storyItem: unwrapSolidCompatibility(props.storyItem)
  });
  registerSolidCompatibilityCleanup(controller.dispose);
  return {
    container: controller.container,
    div: controller.div,
    media: createSolidCompatibilityAccessor(controller.media),
    mediaResult: controller.mediaResult,
    ready: createSolidCompatibilityAccessor(controller.ready),
    thumb: createSolidCompatibilityAccessor(controller.thumb)
  };
};
