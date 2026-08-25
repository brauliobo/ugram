import {mountVueRegion, VueRegionMode} from '@/vue';
import {observeResize} from '@components/resizeObserver';
import AiEditorButton from './AiEditorButton.vue';
import {createAiEditorButtonController} from './aiEditorButtonController';

export default function mountAiEditorButton(options) {
  const controller = createAiEditorButtonController({...options, observeResize});
  const mount = mountVueRegion({
    component: AiEditorButton,
    target: options.target,
    mode: VueRegionMode.VAPOR_WITH_VDOM,
    props: {
      className: options.class,
      controller
    }
  });

  return {
    controller,
    destroy() {
      controller.dispose();
      mount.unmount();
    }
  };
}
