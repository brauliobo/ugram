import ripple from '@components/ripple';
import {mountVue} from '@/vue';
import ChatComposerControls from './ChatComposerControls.vue';

export default function mountChatComposerControls({showEmoji, noRipple}) {
  const host = document.createElement('div');
  host.classList.add('chat-composer-vue-host');
  host.style.display = 'contents';
  host.dataset.vueMountOwner = 'vue';
  const mount = mountVue({
    component: ChatComposerControls,
    target: host,
    props: {showEmoji}
  });
  const elements = mount.instance.getElements();

  ripple(elements.attach);
  if(!noRipple) {
    ripple(elements.send);
  }

  return {
    host,
    ...elements,
    setAttachmentState: mount.instance.setAttachmentState,
    setDisabledState: mount.instance.setDisabledState,
    setEmojiOpen: mount.instance.setEmojiOpen,
    setSendMode: mount.instance.setSendMode,
    unmount: mount.unmount
  };
}
