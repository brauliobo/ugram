import {onBeforeUnmount, shallowRef} from 'vue';

export default function useObservableSnapshot(source) {
  const value = shallowRef(source.getSnapshot());
  const unsubscribe = source.subscribe((next) => {
    value.value = next;
  });
  onBeforeUnmount(unsubscribe);
  return value;
}
