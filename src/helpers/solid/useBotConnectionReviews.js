import useObservableSnapshot from '@helpers/solid/useObservableSnapshot';
import getBotConnectionReviews from '@stores/chatAutomation';

export default function useBotConnectionReviews() {
  return useObservableSnapshot(getBotConnectionReviews());
}
