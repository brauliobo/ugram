export function createChatAutomationConnectionReviewController(options) {
  const listeners = new Set();
  let reviews = options.reviewsSource.getSnapshot();
  let processing = false;
  let disposed = false;
  let actionGeneration = 0;

  const getSnapshot = () => ({
    reviews,
    review: reviews[0],
    processing
  });
  const emit = () => {
    if(disposed)
      return;
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };
  const unsubscribe = options.reviewsSource.subscribe((nextReviews) => {
    reviews = nextReviews;
    emit();
  });

  return {
    getSnapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(getSnapshot());
      return () => listeners.delete(listener);
    },
    async perform(action) {
      const review = reviews[0];
      if(!review || processing)
        return false;
      const generation = ++actionGeneration;
      processing = true;
      emit();
      try {
        const result = await (action === 'confirm' ?
          options.managers.appBusinessManager.confirmBotConnection(review.botId) :
          options.managers.appBusinessManager.rejectBotConnection(review.botId));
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
      listeners.clear();
    }
  };
}
