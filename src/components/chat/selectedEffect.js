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

  const unsubscribe = typeof props.effect?.subscribe === 'function' ?
    props.effect.subscribe((nextEffect) => {
      mount.instance.setEffect(nextEffect);
    }) :
    undefined;

  host.setEffect = mount.instance.setEffect;
  host.getEffect = mount.instance.getEffect;
  host.dispose = () => {
    unsubscribe?.();
    mount.unmount();
  };
  return host;
}
