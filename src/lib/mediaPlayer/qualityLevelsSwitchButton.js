import {mountVueRegion, VueRegionMode} from '@/vue';
import QualityLevelsSwitchButton from '@/vue/media/QualityLevelsSwitchButton.vue';
import {createQualityLevelsModel} from './qualityLevelsModel';

export function createQualityLevelsSwitchButton(props) {
  const element = document.createElement('div');
  const model = createQualityLevelsModel(props.video);
  let controls;
  const mount = mountVueRegion({
    component: QualityLevelsSwitchButton,
    target: element,
    mode: VueRegionMode.PURE_VAPOR,
    props: {
      model,
      skin: props.skin,
      onMenuToggle: props.onMenuToggle,
      controlsRef: (value) => controls = value
    }
  });
  return {
    element,
    get controls() {
      return controls;
    },
    dispose() {
      mount.unmount();
      model.dispose();
      element.remove();
    }
  };
}
