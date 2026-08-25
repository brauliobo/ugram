import {onBeforeUnmount, shallowRef} from 'vue';

export default function usePasskeys(controller, options = {}) {
  const snapshot = shallowRef(controller.getSnapshot());
  const unsubscribe = controller.subscribe((next) => {
    snapshot.value = next;
  });
  onBeforeUnmount(() => {
    unsubscribe();
    if(options.dispose) {
      controller.dispose();
    }
  });
  return {controller, snapshot};
}
