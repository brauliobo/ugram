import rootScope from '@lib/rootScope';
import {createMyStoriesController} from '@components/vueTabs/myStoriesModel';

export function createStoriesProfileController(options) {
  const controller = createMyStoriesController({
    payload: {
      isArchive: !!options.archive,
      chatId: options.peerId?.isAnyChat?.() ? options.peerId.toChatId() : undefined
    },
    peerId: options.peerId,
    storiesManager: rootScope.managers.appStoriesManager,
    events: options.events,
    resolvePreview: options.resolvePreview,
    openStory: options.openStory
  });
  controller.peerId = options.peerId;
  return controller;
}
