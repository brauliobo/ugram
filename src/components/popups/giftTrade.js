import {VueRegionMode} from '@/vue';
import backend from '@backend';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import SellStarGiftPopup from '@components/popups/SellStarGiftPopup.vue';
import CreateStarGiftOfferPopup from '@components/popups/CreateStarGiftOfferPopup.vue';
import BuyResaleGiftPopup from '@components/popups/BuyResaleGiftPopup.vue';
import sell from '@components/popups/sellStarGift.module.scss';
import offer from '@components/popups/createStarGiftOffer.module.scss';
import buy from '@components/popups/buyResaleGift.module.scss';
import wrapPeerTitle from '@components/wrappers/peerTitle';

function showGiftTrade(layoutComponent, styles, testId, layoutProps) {
  const popup = createVuePopup({
    className: styles.popup,
    containerClass: styles.popupContainer,
    closable: true,
    layoutComponent,
    layoutProps,
    mode: VueRegionMode.PURE_VAPOR,
    overlayClosable: true,
    showAvatar: false,
    testId
  });
  popup.show();
}

export async function sellGift(gift, allowUnlist, onFinish) {
  const [limits, floorPrice] = await Promise.all([
    backend.session.getLimits(),
    backend.payments.getFloorPrice(backend.model.gift.details(gift.raw).giftId)
  ]);
  showGiftTrade(SellStarGiftPopup, sell, 'sell-star-gift-popup', {gift, allowUnlist, limits, floorPrice, onFinish});
}

export async function offerGift(gift, onCreated) {
  const title = await wrapPeerTitle({
    peerId: backend.model.gift.details(gift.raw).ownerPeerId,
    onlyFirstName: true,
    plainText: true
  });
  showGiftTrade(CreateStarGiftOfferPopup, offer, 'create-star-gift-offer-popup', {gift, peerTitle: title.textContent, onCreated});
}

export function buyGift(gift, recipientId, onFinish) {
  showGiftTrade(BuyResaleGiftPopup, buy, 'buy-resale-gift-popup', {gift, recipientId, onFinish});
}
