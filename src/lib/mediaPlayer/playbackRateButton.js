import appMediaPlaybackController from '@components/appMediaPlaybackController';
import {mountVueRegion, VueRegionMode} from '@/vue';
import PlaybackRateButton from '@/vue/media/PlaybackRateButton.vue';
import {createPlaybackRateModel} from './playbackRateModel';

export function createPlaybackRateButton(props) {
  const element = document.createElement('div');
  const model = createPlaybackRateModel(props.controller || appMediaPlaybackController);
  let controls;
  const mount = mountVueRegion({
    component: PlaybackRateButton,
    target: element,
    mode: VueRegionMode.PURE_VAPOR,
    props: {
      skin: props.skin,
      model,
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
