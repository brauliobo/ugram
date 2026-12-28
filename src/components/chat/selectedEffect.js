import {createEffect, getOwner, onCleanup} from 'solid-js';
import {mountVueRegion, VueRegionMode} from '@/vue';
import SelectedEffectView from '@components/chat/SelectedEffect.vue';

export default function SelectedEffect(props = {}) {
  const host = document.createElement('div');
  host.style.display = 'contents';
  const hasAccessor = typeof props.effect === 'function';
  const initialEffect = hasAccessor ? props.effect() : props.effect;

  const mount = mountVueRegion({
    component: SelectedEffectView,
    mode: VueRegionMode.PURE_VAPOR,
    props: {
      initialEffect,
      renderer: props.renderer
    },
    target: host
  });

  if(hasAccessor && getOwner()) {
    createEffect(() => {
      mount.instance.setEffect(props.effect());
    });
    onCleanup(() => {
      mount.unmount();
    });
  }

  host.setEffect = mount.instance.setEffect;
  host.getEffect = mount.instance.getEffect;
  host.dispose = () => {
    mount.unmount();
  };
  return host;
}
