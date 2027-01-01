import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import deepEqual from '@helpers/object/deepEqual';
import backend, {BACKEND_EVENTS} from '@backend';

const EMPTY_REVIEWS = [];

function createBotConnectionReviewsSource() {
  const observable = createObservableSnapshot(EMPTY_REVIEWS, {equals: deepEqual});
  let started = false;
  let updateVersion = 0;

  const publish = (reviews) => {
    ++updateVersion;
    observable.setSnapshot(reviews);
  };

  const start = () => {
    if(started) {
      return;
    }

    started = true;
    backend.events.on(BACKEND_EVENTS.BOT_CONNECTION_REVIEWS_UPDATE, publish);
    const requestVersion = updateVersion;
    void backend.business.getBotConnectionReviews().then((reviews) => {
      if(requestVersion === updateVersion) {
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
    }
  };
}

export const botConnectionReviewsSource = createBotConnectionReviewsSource();

const botConnectionReviews = createSnapshotAccessor(botConnectionReviewsSource);

export default function getBotConnectionReviews() {
  return botConnectionReviews;
}
