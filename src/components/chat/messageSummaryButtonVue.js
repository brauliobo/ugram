import {mountVueRegion, VueRegionMode} from '@/vue';
import MessageSummaryButton from '@/vue/chat/messages/MessageSummaryButton.vue';

export default function mountMessageSummaryButton(options) {
  const host = document.createElement('div');
  const handle = mountVueRegion({
    component: MessageSummaryButton,
    mode: VueRegionMode.PURE_VAPOR,
    props: options,
    target: host
  });
  const element = host.firstElementChild;
  options.middleware.onDestroy(handle.unmount);
  return {
    element,
    setSparkles(sparkles) {
      handle.instance.sparklesHost.append(sparkles);
    }
  };
}
