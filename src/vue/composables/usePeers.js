import {computed, onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {createPeersAdapter} from '@/vue/adapters/peers';

const read = (value) => typeof value === 'function' ? value() : value?.value ?? value;

export default function usePeers(options = {}) {
  const adapter = options.adapter || createPeersAdapter();
  const lifecycle = createAdapterLifecycle();
  const revision = ref(0);
  adapter.subscribe(() => revision.value++, lifecycle);
  onBeforeUnmount(() => lifecycle.dispose());

  const peer = (peerId) => computed(() => {
    revision.value;
    return adapter.getPeer(read(peerId));
  });

  return {adapter, peer};
}
