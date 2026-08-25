import {mountVue} from '@/vue';
import ChatBubbleList from '@/vue/chat/messages/ChatBubbleList.vue';

const REQUIRED_ELEMENTS = [
  'container',
  'chatInner',
  'floatingSeparatorsContainer',
  'remover',
  'scrollableContainer'
];

export function mountChatBubbleList() {
  const host = document.createElement('div');
  const mountHandle = mountVue({
    component: ChatBubbleList,
    target: host
  });
  if(typeof mountHandle.instance?.getElements !== 'function') {
    mountHandle.unmount();
    throw new Error('Chat bubble list did not expose its element contract');
  }

  const elements = mountHandle.instance.getElements();
  for(const name of REQUIRED_ELEMENTS) {
    if(!(elements[name] instanceof HTMLElement)) {
      mountHandle.unmount();
      throw new Error(`Chat bubble list did not expose required element: ${name}`);
    }
  }
  if(elements.container !== host.firstElementChild) {
    mountHandle.unmount();
    throw new Error('Chat bubble list root does not match its mount root');
  }

  let destroyed = false;
  return {
    ...elements,
    destroy() {
      if(destroyed) return;
      destroyed = true;
      mountHandle.unmount();
      elements.container.remove();
      host.remove();
    }
  };
}

export default mountChatBubbleList;
