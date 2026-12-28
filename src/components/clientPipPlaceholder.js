import {mountVueRegion, VueRegionMode} from '@/vue';
import ClientPipPlaceholderView from '@components/ClientPipPlaceholder.vue';

export default function ClientPipPlaceholder(props = {}) {
  const host = document.createElement('div');
  host.style.display = 'contents';
  const mount = mountVueRegion({
    component: ClientPipPlaceholderView,
    mode: VueRegionMode.PURE_VAPOR,
    props: {onReturn: props.onReturn},
    target: host
  });
  host.dispose = () => {
    mount.unmount();
  };
  return host;
}
