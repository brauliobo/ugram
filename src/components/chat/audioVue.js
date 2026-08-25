import {mountVueRegion, VueRegionMode} from '@/vue';
import ChatAudioPlate from '@/vue/chat/ChatAudioPlate.vue';
export function mountChatAudioPlate(model) {
  const host = document.createElement('div');
  host.className = 'chat-audio-vue-host';
  host.style.display = 'contents';
  const mountHandle = mountVueRegion({
    component: ChatAudioPlate,
    target: host,
    mode: VueRegionMode.PURE_VAPOR,
    props: {model}
  });
  return {
    container: host,
    destroy() {
      model.dispose();
      mountHandle.unmount();
      host.remove();
    }
  };
}
