import ripple from '@components/ripple';
import {mountVueRegion, VueRegionMode} from '@/vue';
import ChatComposerControls from './ChatComposerControls.vue';

function createDefaultSelectedEffectRenderer() {
  let rendererPromise;
  return (...args) => {
    rendererPromise ||= import('./composerSelectedEffect')
      .then(({default: createRenderer}) => createRenderer());
    return rendererPromise.then((renderer) => renderer(...args));
  };
}

export default function mountChatComposerControls({
  showEmoji,
  noRipple,
  renderSelectedEffect = createDefaultSelectedEffectRenderer()
}) {
  const host = document.createElement('div');
  host.classList.add('chat-composer-vue-host');
  host.style.display = 'contents';
  host.dataset.vueMountOwner = 'vue';
  const mount = mountVueRegion({
    component: ChatComposerControls,
    target: host,
    props: {renderSelectedEffect, showEmoji},
    mode: VueRegionMode.VAPOR_WITH_VDOM
  });
  const elements = mount.instance.getElements();

  ripple(elements.attach);
  if(!noRipple) {
    ripple(elements.send);
  }

  return {
    host,
    ...elements,
    configureAiEditor: mount.instance.configureAiEditor,
    getSelectedEffect: mount.instance.getSelectedEffect,
    setAiEditorState: mount.instance.setAiEditorState,
    setAttachmentState: mount.instance.setAttachmentState,
    setDisabledState: mount.instance.setDisabledState,
    setEmojiOpen: mount.instance.setEmojiOpen,
    setResponsiveTarget: mount.instance.setResponsiveTarget,
    setSelectedEffect: mount.instance.setSelectedEffect,
    setSendMode: mount.instance.setSendMode,
    unmount: mount.unmount
  };
}
