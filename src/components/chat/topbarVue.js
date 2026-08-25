import {mountVueRegion, VueRegionMode} from '@/vue';
import ChatTopbarShell from '@/vue/chat/ChatTopbarShell.vue';

export function mountChatTopbarShell(options) {
  const host = document.createElement('div');
  const mountHandle = mountVueRegion({
    component: ChatTopbarShell,
    mode: VueRegionMode.PURE_VAPOR,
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
      // Vue owns the vnode tree, so restore nodes moved by the chat shell before
      // unmounting. This keeps cleanup deterministic for PiP/preview hosts too.
      if(elements.chatUtils.parentNode === null) {
        elements.chatInfoContainer.append(elements.chatUtils);
      }
      if(elements.floatingPlatesWrapper.parentNode === null) {
        elements.container.append(elements.floatingPlatesWrapper);
      }
      if(elements.container.parentNode !== host) {
        host.append(elements.container);
      }
      mountHandle.unmount();
      host.remove();
    }
  };
}
