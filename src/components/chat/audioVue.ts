import {mountVue, type VueMountHandle} from '@/vue';
import ChatAudioPlate from '@/vue/chat/ChatAudioPlate.vue';
import type {ChatAudioModel} from '@components/chat/audioModel';

export type ChatAudioVueController = {
  container: HTMLElement,
  destroy: () => void
};

export function mountChatAudioPlate(model: ChatAudioModel): ChatAudioVueController {
  const host = document.createElement('div');
  const mountHandle: VueMountHandle = mountVue({
    component: ChatAudioPlate,
    target: host,
    props: {model}
  });
  const container = host.firstElementChild as HTMLElement;

  return {
    container,
    destroy() {
      model.dispose();
      mountHandle.unmount();
      host.remove();
    }
  };
}

