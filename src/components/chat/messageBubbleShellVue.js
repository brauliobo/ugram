import {mountVueRegion, VueRegionMode} from '@/vue';
import MessageBubbleShell from '@/vue/chat/messages/MessageBubbleShell.vue';

let template;

function createBubbleTemplate() {
  const mount = mountVueRegion({
    component: MessageBubbleShell,
    mode:      VueRegionMode.PURE_VAPOR,
    target:    document.createElement('div')
  });
  const {contentWrapper} = mount.instance.getElements();
  const wrapper = contentWrapper.cloneNode(true);
  mount.unmount();
  return wrapper;
}

export default function mountMessageBubbleShell(bubble) {
  template ??= createBubbleTemplate();
  const contentWrapper = template.cloneNode(true);
  const bubbleContent  = contentWrapper.firstElementChild;
  const [message, service] = bubbleContent.children;
  bubble.append(contentWrapper);
  return {
    contentWrapper,
    bubbleContent,
    message,
    service,
    showService() {
      message.classList.add('hide');
      message.replaceChildren();
      service.classList.remove('hide');
      return service;
    }
  };
}
