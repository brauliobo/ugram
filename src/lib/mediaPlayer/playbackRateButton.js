import appMediaPlaybackController from '@components/appMediaPlaybackController';
import {mountVue} from '@/vue';
import PlaybackRateButton from '@/vue/media/PlaybackRateButton.vue';
import {createPlaybackRateModel} from './playbackRateModel';

export function createPlaybackRateButton(props) {
  const element = document.createElement('div');
  const model = createPlaybackRateModel();
  let controls;
  const mount = mountVue({
    component: PlaybackRateButton,
    target: element,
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
