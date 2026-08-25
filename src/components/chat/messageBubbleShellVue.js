import {mountVueRegion, VueRegionMode} from '@/vue';
import MessageBubbleShell from '@/vue/chat/messages/MessageBubbleShell.vue';

const REQUIRED_ELEMENTS = ['bubbleContent', 'contentWrapper', 'message', 'service'];

export function mountMessageBubbleShell({bubble, middleware}) {
  const mountHandle = mountVueRegion({
    component: MessageBubbleShell,
    mode: VueRegionMode.PURE_VAPOR,
    target: bubble
  });
  if(typeof mountHandle.instance?.getElements !== 'function') {
    mountHandle.unmount();
    throw new Error('Message bubble shell did not expose its element contract');
  }

  const elements = mountHandle.instance.getElements();
  for(const name of REQUIRED_ELEMENTS) {
    if(!(elements[name] instanceof HTMLElement)) {
      mountHandle.unmount();
      throw new Error(`Message bubble shell did not expose required element: ${name}`);
    }
  }

  let destroyed = false;
  const destroy = () => {
    if(destroyed) return;
    destroyed = true;
    mountHandle.unmount();
  };
  middleware.onDestroy(destroy);

  return {
    ...elements,
    destroy,
    showRegular() {
      elements.service.classList.add('hide');
      elements.service.replaceChildren();
      elements.message.classList.remove('hide');
      return elements.message;
    },
    showService() {
      elements.message.classList.add('hide');
      elements.message.replaceChildren();
      elements.service.classList.remove('hide');
      elements.service.replaceChildren();
      return elements.service;
    }
  };
}

export default mountMessageBubbleShell;
