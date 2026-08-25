export function getTopbarIdentity(chat) {
  return [
    chat.peerId || 0,
    chat.threadId || 0,
    chat.monoforumThreadId || 0,
    chat.type
  ].join(':');
}

export function createAsyncVerificationGuard(getIdentity) {
  let generation = 0;

  return {
    invalidate() {
      generation++;
    },
    async verify(buttons) {
      const currentGeneration = ++generation;
      const identity = getIdentity();
      const results = await Promise.all(buttons.map(async(button) => ({
        button,
        result: await button.verify()
      })));

      if(currentGeneration !== generation || identity !== getIdentity()) {
        return;
      }

      results.forEach(({button, result}) => {
        button.element?.classList.toggle('hide', !result);
      });
    }
  };
}

export function createTopbarShellModel(actions) {
  return {
    activateBack: actions.activateBack,
    activateProfile: actions.activateProfile
  };
}

export function subscribeHistoryCounter(options) {
  const initial = options.accessor.getSnapshot();
  let count = initial.count;
  let wasFetched = initial.wasFetched;

  const update = (historyStorage) => {
    if(historyStorage.count === count && historyStorage.wasFetched === wasFetched) return;
    count = historyStorage.count;
    wasFetched = historyStorage.wasFetched;
    options.onCount(count - (options.minusFirst ? 1 : 0));
  };

  if(options.displayLoading && wasFetched) {
    options.onCount(count - (options.minusFirst ? 1 : 0));
  }

  const unsubscribe = options.accessor.subscribe(update);
  options.middleware.onClean(unsubscribe);
  return unsubscribe;
}
