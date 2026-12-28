import {VueRegionMode} from '@/vue';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import CreateStarGiftOfferPopup from '@components/popups/CreateStarGiftOfferPopup.vue';
import styles from '@components/popups/createStarGiftOffer.module.scss';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import rootScope from '@lib/rootScope';

export async function showCreateStarGiftOfferPopup(options) {
  const gift = options.gift.raw;
  const peerTitleNode = await wrapPeerTitle({
    peerId: getPeerId(gift.owner_id),
    onlyFirstName: true,
    plainText: true
  });
  const peerTitle = typeof peerTitleNode === 'string' ?
    peerTitleNode :
    (peerTitleNode?.textContent || '');

  let isCreated = false;
  const popup = createVuePopup({
    className: styles.popup,
    containerClass: styles.popupContainer,
    closable: true,
    layoutComponent: CreateStarGiftOfferPopup,
    layoutProps: {
      gift: options.gift,
      peerTitle,
      onCreated: () => {
        isCreated = true;
        options.onFinish?.('created');
      }
    },
    managers: rootScope.managers,
    mode: VueRegionMode.PURE_VAPOR,
    overlayClosable: true,
    showAvatar: false,
    testId: 'create-star-gift-offer-popup'
  });

  popup.addEventListener('close', () => {
    if(!isCreated) {
      options.onFinish?.('cancel');
    }
  });

  popup.show();
  return popup;
}
