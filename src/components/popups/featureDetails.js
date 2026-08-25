import {VueRegionMode} from '@/vue';
import rootScope from '@lib/rootScope';
import {createVuePopup} from './vuePopupLifecycle';
import FeatureDetailsPopup from './FeatureDetailsPopup.vue';

export default function showFeatureDetailsPopup(props) {
  const popup = createVuePopup({
    className: 'popup-feature-details',
    closable: true,
    layoutComponent: FeatureDetailsPopup,
    layoutProps: props,
    managers: rootScope.managers,
    mode: VueRegionMode.PURE_VAPOR,
    overlayClosable: true,
    showAvatar: false,
    testId: 'feature-details-popup'
  });
  popup.show();
  return () => popup.requestClose();
}
