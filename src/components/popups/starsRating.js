import {VueRegionMode} from '@/vue';
import rootScope from '@lib/rootScope';
import {createVuePopup} from './vuePopupLifecycle';
import StarsRatingPopup from './StarsRatingPopup.vue';

export default function showStarsRatingPopup(props) {
  const popup = createVuePopup({
    className: 'popup-stars-rating',
    closable: true,
    layoutComponent: StarsRatingPopup,
    layoutProps: props,
    managers: rootScope.managers,
    mode: VueRegionMode.PURE_VAPOR,
    overlayClosable: true,
    showAvatar: false,
    testId: 'stars-rating-popup'
  });
  popup.show();
  return popup;
}

