import {mountVue} from '@/vue';
import MediaPreview from '@/vue/media/MediaPreview.vue';
import styles from './preview.module.scss';

export function createPreviewModel(storyboard) {
  let state = {storyboard, time: 0, visible: false};
  const listeners = new Set();
  const update = (patch) => {
    state = {...state, ...patch};
    listeners.forEach((listener) => listener(state));
  };
  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },
    setTime: (time) => update({time}),
    setVisible: (visible) => update({visible}),
    dispose: () => listeners.clear()
  };
}

export function createPreview(props) {
  const element = document.createElement('div');
  element.classList.add(styles.Preview);
  const model = createPreviewModel(props.storyboard);
  const mount = mountVue({component: MediaPreview, target: element, props: {model}});
  return {
    element,
    controls: model,
    dispose() {
      mount.unmount();
      model.dispose();
      element.remove();
    }
  };
}
