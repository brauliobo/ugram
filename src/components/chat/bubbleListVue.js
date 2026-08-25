import {mountVueRegion, VueRegionMode} from '@/vue';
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
  host.classList.add('bubbles', 'scrolled-down');
  host.dataset.testid = 'chat-bubble-list';
  const mountHandle = mountVueRegion({
    component: ChatBubbleList,
    mode: VueRegionMode.PURE_VAPOR,
    props: {container: host},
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
  if(elements.container !== host) {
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
      host.remove();
    }
  };
}

export default mountChatBubbleList;
