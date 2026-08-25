import {mountVue} from '@/vue';
import ChecklistBubble from '@/vue/chat/messages/ChecklistBubble.vue';

export default function mountChecklistBubble(options) {
  const handle = mountVue({
    component: ChecklistBubble,
    props: options,
    target: options.target
  });
  options.middleware.onDestroy(() => handle.unmount());
  return handle;
}
