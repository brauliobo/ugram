import {VueRegionMode} from '@/vue';
import rootScope from '@lib/rootScope';
import {createVuePopup} from './vuePopupLifecycle';
import StarGiftUpgradePricePopup from './StarGiftUpgradePricePopup.vue';

export function createStarGiftUpgradePricePopup(props) {
  const popup = createVuePopup({
    className: 'popup-star-gift-upgrade-price',
    closable: true,
    layoutComponent: StarGiftUpgradePricePopup,
    layoutProps: props,
    managers: rootScope.managers,
    mode: VueRegionMode.PURE_VAPOR,
    overlayClosable: true,
    showAvatar: false,
    testId: 'star-gift-upgrade-price-popup'
  });
  popup.show();
  return popup;
}
