import {computed, onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {createPeersAdapter} from '@/vue/adapters/peers';

const read = (value) => typeof value === 'function' ? value() : value?.value ?? value;

function matchesChange(change, targetPeerId) {
  if(targetPeerId === undefined || targetPeerId === null) {
    return false;
  }
  if(!change) {
    return true;
  }
  const targetKey = '' + targetPeerId;
  if(change.peerId !== undefined) {
    return '' + change.peerId === targetKey;
  }
  if(Array.isArray(change.peerIds)) {
    return change.peerIds.some((id) => '' + id === targetKey);
  }
  return true;
}

export default function usePeers(options = {}) {
  const adapter = options.adapter || createPeersAdapter();
  const lifecycle = createAdapterLifecycle();
  const trackedEntries = new Set();
  let subscribed = false;

  const ensureSubscribed = () => {
    if(subscribed) return;
    subscribed = true;
    adapter.subscribe((snapshot) => {
      const change = snapshot?.change;
      for(const entry of trackedEntries) {
        if(matchesChange(change, read(entry.peerId))) {
          entry.revision.value++;
        }
      }
    }, lifecycle);
  };

  onBeforeUnmount(() => {
    trackedEntries.clear();
    lifecycle.dispose();
  });

  const peer = (peerId) => {
    const revision = ref(0);
    trackedEntries.add({peerId, revision});
    ensureSubscribed();
    return computed(() => {
      revision.value;
      return adapter.getPeer(read(peerId));
    });
  };

  return {adapter, peer};
}
