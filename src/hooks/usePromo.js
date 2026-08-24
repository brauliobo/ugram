import useObservableSnapshot from '@helpers/solid/useObservableSnapshot';
import {
  useDismissedSuggestions as getDismissedSuggestions,
  usePendingSuggestions as getPendingSuggestions,
  usePromoDataLoaded as getPromoDataLoaded
} from '@stores/promo';

export function usePendingSuggestions() {
  return useObservableSnapshot(getPendingSuggestions());
}

export function useDismissedSuggestions() {
  return useObservableSnapshot(getDismissedSuggestions());
}

export function usePromoDataLoaded() {
  return useObservableSnapshot(getPromoDataLoaded());
}
