import {mountVueRegion, VueRegionMode} from '@/vue';
import ChecklistBubble from '@/vue/chat/messages/ChecklistBubble.vue';

export default function mountChecklistBubble(options) {
  const handle = mountVueRegion({
    component: ChecklistBubble,
    props: options,
    target: options.target,
    mode: VueRegionMode.PURE_VAPOR
  });
  options.middleware.onDestroy(() => handle.unmount());
  return handle;
}
