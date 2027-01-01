import {createSnapshotPublisher} from '@helpers/observableSnapshot';
import backend from '@backend';
export function createChatAutomationConnectionReviewController(options) {
  let reviews = options.reviewsSource.getSnapshot();
  let processing = false;
  let disposed = false;
  let actionGeneration = 0;

  const getSnapshot = () => ({
    reviews,
    review: reviews[0],
    processing
  });
  const {emit, subscribe, clearListeners} = createSnapshotPublisher(getSnapshot);
  const unsubscribe = options.reviewsSource.subscribe((nextReviews) => {
    reviews = nextReviews;
    emit();
  });

  return {
    getSnapshot,
    subscribe,
    async perform(action) {
      const review = reviews[0];
      if(!review || processing)
        return false;
      const generation = ++actionGeneration;
      processing = true;
      emit();
      try {
        const result = await (action === 'confirm' ?
          backend.business.confirmBotConnection(review.botId) :
          backend.business.rejectBotConnection(review.botId));
        if(result)
          options.onSuccess?.(action);
        return result;
      } catch(error) {
        options.onError?.(error);
        return false;
      } finally {
        if(!disposed && generation === actionGeneration) {
          processing = false;
          emit();
        }
      }
    },
    dispose() {
      if(disposed)
        return;
      disposed = true;
      ++actionGeneration;
      unsubscribe();
      clearListeners();
    }
  };
}
