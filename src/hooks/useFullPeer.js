import useObservableSnapshot from '@helpers/solid/useObservableSnapshot';
import {getFullPeerAccessor} from '@stores/fullPeers';

export default function useFullPeer(peerId) {
  return useObservableSnapshot(getFullPeerAccessor(peerId), {equals: false});
}
