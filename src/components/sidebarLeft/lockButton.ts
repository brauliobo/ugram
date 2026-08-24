import {mountVue, type VueMountHandle} from '@/vue';
import LockButton from '@/vue/sidebar/LockButton.vue';

export default function createLockButton() {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'btn-icon sidebar-lock-button';

  const mount: VueMountHandle = mountVue({
    component: LockButton,
    target: element,
    props: {button: element}
  });

  return {
    element,
    dispose: () => mount.unmount()
  };
}
