import {mountVue} from '@/vue';
import {observeResize} from '@components/resizeObserver';
import AiEditorButton from './AiEditorButton.vue';
import {createAiEditorButtonController} from './aiEditorButtonController';

export default function mountAiEditorButton(options) {
  const controller = createAiEditorButtonController({...options, observeResize});
  const mount = mountVue({
    component: AiEditorButton,
    target: options.target,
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
