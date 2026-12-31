import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import deepEqual from '@helpers/object/deepEqual';
import rootScope from '@lib/rootScope';
import backend from '@backend';

const EMPTY_REVIEWS = [];

export function createBotConnectionReviewsSource(options) {
  const observable = createObservableSnapshot(EMPTY_REVIEWS, {equals: deepEqual});
  let started = false;
  let disposed = false;
  let updateVersion = 0;
  let unsubscribe;

  const publish = (reviews) => {
    if(disposed) {
      return;
    }

    ++updateVersion;
    observable.setSnapshot(reviews);
  };

  const start = () => {
    if(started || disposed) {
      return;
    }

    started = true;
    unsubscribe = options.subscribe(publish);
    const requestVersion = updateVersion;
    void options.getCurrent().then((reviews) => {
      if(!disposed && requestVersion === updateVersion) {
        observable.setSnapshot(reviews);
      }
    }).catch(() => {});
  };

  return {
    getSnapshot() {
      start();
      return observable.getSnapshot();
    },
    subscribe(listener) {
      start();
      return observable.subscribe(listener);
    },
    dispose() {
      if(disposed) {
        return;
      }

      disposed = true;
      ++updateVersion;
      unsubscribe?.();
    }
  };
}

export const botConnectionReviewsSource = createBotConnectionReviewsSource({
  getCurrent: () => backend.business.getBotConnectionReviews(),
  subscribe(listener) {
    rootScope.addEventListener('bot_connection_reviews_update', listener);
    return () => rootScope.removeEventListener('bot_connection_reviews_update', listener);
  }
});

const botConnectionReviews = createSnapshotAccessor(botConnectionReviewsSource);

export default function getBotConnectionReviews() {
  return botConnectionReviews;
}
