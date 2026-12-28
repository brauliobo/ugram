import {mountVueRegion, VueRegionMode} from '@/vue';
import IconLibraryView from '@components/iconLibrary/IconLibrary.vue';

export default function IconLibrary() {
  const host = document.createElement('div');
  host.style.display = 'contents';
  const mount = mountVueRegion({
    component: IconLibraryView,
    mode: VueRegionMode.PURE_VAPOR,
    target: host
  });
  host.dispose = () => {
    mount.unmount();
  };
  return host;
}
