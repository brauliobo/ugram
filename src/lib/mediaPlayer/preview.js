import {mountVueRegion, VueRegionMode} from '@/vue';
import MediaPreview from '@/vue/media/MediaPreview.vue';
import styles from './preview.module.scss';
import {createPreviewModel} from './previewModel';

export function createPreview(props) {
  const element = document.createElement('div');
  element.classList.add(styles.Preview);
  const model = createPreviewModel(props.storyboard);
  const mount = mountVueRegion({
    component: MediaPreview,
    target: element,
    mode: VueRegionMode.PURE_VAPOR,
    props: {model}
  });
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
