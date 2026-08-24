import {onBeforeUnmount, shallowRef} from 'vue';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {createUnconfirmedAuthorizationsAdapter} from '@/vue/adapters/unconfirmedAuthorizations';

export default function useUnconfirmedAuthorizations(providedAdapter) {
  const adapter = providedAdapter || createUnconfirmedAuthorizationsAdapter();
  const lifecycle = createAdapterLifecycle();
  const authorizations = shallowRef(adapter.getSnapshot());

  adapter.subscribe((updated) => {
    authorizations.value = updated;
  }, lifecycle);
  onBeforeUnmount(() => lifecycle.dispose());

  return {
    adapter,
    authorizations
  };
}
