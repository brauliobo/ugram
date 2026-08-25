import {mountVueRegion, VueRegionMode} from '@/vue';
import StarGiftTransferPreviewSurface from '@components/stargifts/StarGiftTransferPreview.vue';

export function StarGiftTransferPreview(props = {}) {
  const target = document.createElement('div');
  const mount = mountVueRegion({
    component: StarGiftTransferPreviewSurface,
    mode: VueRegionMode.PURE_VAPOR,
    target,
    props
  });
  target.destroy = () => mount.unmount();
  return target;
}
