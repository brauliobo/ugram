import {mountVue} from '@/vue';
import ChatTopbarShell from '@/vue/chat/ChatTopbarShell.vue';

export function mountChatTopbarShell(options) {
  const host = document.createElement('div');
  const mountHandle = mountVue({
    component: ChatTopbarShell,
    target: host,
    props: options
  });
  if(typeof mountHandle.instance?.getElements !== 'function') {
    mountHandle.unmount();
    throw new Error('Chat topbar shell did not expose its required element contract');
  }
  const elements = mountHandle.instance.getElements();
  for(const [name, element] of Object.entries(elements)) {
    if(!(element instanceof HTMLElement)) {
      mountHandle.unmount();
      throw new Error(`Chat topbar shell did not expose required element: ${name}`);
    }
  }

  if(elements.container !== host.firstElementChild) {
    mountHandle.unmount();
    throw new Error('Chat topbar shell root does not match its mount root');
  }

  if(options.isPreview) {
    elements.chatUtils.remove();
    elements.floatingPlatesWrapper.remove();
  }

  let destroyed = false;

  return {
    ...elements,
    destroy() {
      if(destroyed) {
        return;
      }
      destroyed = true;
      mountHandle.unmount();
      host.remove();
    }
  };
}
