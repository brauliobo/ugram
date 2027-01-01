import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import backend, {BACKEND_EVENTS} from '@backend';

const equalSets = (left, right) => {
  if(left === right) {
    return true;
  }

  return left.size === right.size && [...left].every((value) => right.has(value));
};

export function createPromoStore(options) {
  const pendingSuggestionsSource = createObservableSnapshot(new Set(), {equals: equalSets});
  const dismissedSuggestionsSource = createObservableSnapshot(new Set(), {equals: equalSets});
  const promotionSource = createObservableSnapshot(undefined);
  const promoDataLoadedSource = createObservableSnapshot(false);
  const pendingSuggestions = createSnapshotAccessor(pendingSuggestionsSource);
  const dismissedSuggestions = createSnapshotAccessor(dismissedSuggestionsSource);
  const promoDataLoaded = createSnapshotAccessor(promoDataLoadedSource);
  let started = false;
  let updateVersion = 0;

  const applyPromoData = (data) => {
    pendingSuggestionsSource.setSnapshot(new Set(data.pendingSuggestions));
    dismissedSuggestionsSource.setSnapshot(new Set(data.dismissedSuggestions));
    promotionSource.setSnapshot(data.promotion);
    promoDataLoadedSource.setSnapshot(true);
  };

  const start = () => {
    if(started) {
      return;
    }

    started = true;
    options.subscribe((data) => {
      ++updateVersion;
      applyPromoData(data);
    });

    const requestVersion = updateVersion;
    void options.getPromoData().then((data) => {
      if(requestVersion === updateVersion) {
        applyPromoData(data);
      }
    }).catch(() => {});
  };

  return {
    usePromotion() {
      start();
      return createSnapshotAccessor(promotionSource);
    },
    usePendingSuggestions() {
      start();
      return pendingSuggestions;
    },
    useDismissedSuggestions() {
      start();
      return dismissedSuggestions;
    },
    usePromoDataLoaded() {
      start();
      return promoDataLoaded;
    }
  };
}

const promoStore = createPromoStore({
  getPromoData: () => backend.account.getPromoData(),
  subscribe: (listener) => backend.events.on(BACKEND_EVENTS.PROMO_DATA_UPDATE, listener)
});

export const usePromotion = promoStore.usePromotion;
export const usePendingSuggestions = promoStore.usePendingSuggestions;
export const useDismissedSuggestions = promoStore.useDismissedSuggestions;
export const usePromoDataLoaded = promoStore.usePromoDataLoaded;
