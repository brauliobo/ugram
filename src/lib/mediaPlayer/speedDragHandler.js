import {mountVueRegion, VueRegionMode} from '@/vue';
import SpeedDragHandler from '@/vue/media/SpeedDragHandler.vue';
import {createSpeedDragModel} from './speedDragModel';

export function createSpeedDragHandler(props) {
  const element = document.createElement('div');
  const model = createSpeedDragModel(props);
  const mount = mountVueRegion({
    component: SpeedDragHandler,
    target: element,
    mode: VueRegionMode.PURE_VAPOR,
    props: {model}
  });
  return {
    element,
    controls: {isChangingSpeed: model.isChangingSpeed},
    dispose() {
      mount.unmount();
      model.dispose();
      element.remove();
    }
  };
}
