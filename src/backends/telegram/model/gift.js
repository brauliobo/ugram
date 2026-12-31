import {GiftKind} from '@backend/model/kinds.js';
import {getCollectibleName} from '@appManagers/utils/gifts/getCollectibleName';
import getStarGiftMessageTextDetails from '@appManagers/utils/gifts/getStarGiftMessageTextDetails';
import getStarGiftSendPolicy from '@appManagers/utils/gifts/getStarGiftSendPolicy';
import {inputStarGiftEquals} from '@appManagers/utils/gifts/inputStarGiftEquals';
import {updateStarGift} from '@appManagers/utils/gifts/updateStarGift';
import setBooleanFlag from '@helpers/object/setBooleanFlag';

const GIFT_KIND_MAP = Object.freeze({
  starGift: GiftKind.REGULAR,
  starGiftUnique: GiftKind.UNIQUE
});

export default Object.freeze({
  kind: (gift) => (gift && GIFT_KIND_MAP[gift._]) || GiftKind.EMPTY,
  isUnique: (gift) => gift?._ === 'starGiftUnique',
  isRegular: (gift) => gift?._ === 'starGift',
  isAuction: (gift) => !!gift?.pFlags?.auction,
  isBirthday: (gift) => !!gift?.pFlags?.birthday,
  isCrafted: (gift) => !!gift?.pFlags?.crafted,
  isRequirePremium: (gift) => !!gift?.pFlags?.require_premium,
  isResaleTonOnly: (gift) => !!gift?.pFlags?.resale_ton_only,
  isLastSaleOnFragment: (value) => !!value?.pFlags?.last_sale_on_fragment,
  isSavedUnsaved: (saved) => !!saved?.pFlags?.unsaved,
  isSavedNameHidden: (saved) => !!saved?.pFlags?.name_hidden,
  isSavedPinnedToTop: (saved) => !!saved?.pFlags?.pinned_to_top,
  canUpgrade: (saved) => !!saved?.pFlags?.can_upgrade,
  isPrepaidGiveaway: (entity) => entity?._ === 'prepaidGiveaway',
  isPrepaidStarsGiveaway: (entity) => entity?._ === 'prepaidStarsGiveaway',
  isCheckedGiftCode: (entity) => entity?._ === 'payments.checkedGiftCode',
  isGiveawayInfoResults: (entity) => entity?._ === 'payments.giveawayInfoResults',
  isPremiumGiftCodeOption: (entity) => entity?._ === 'premiumGiftCodeOption',
  isOptionExtended: (option) => !!option?.pFlags?.extended,
  collectibleName: getCollectibleName,
  sendPolicy: (gift, disallowedGifts) => getStarGiftSendPolicy(gift, disallowedGifts?.pFlags || disallowedGifts),
  isSaved: (saved) => !!saved?.pFlags,
  messageTextDetails: getStarGiftMessageTextDetails,
  equalsInput: inputStarGiftEquals,
  applyUpdate: updateStarGift,
  withSavedPinned: (item, pinned) => {
    const next = {...item, saved: {...item.saved, pFlags: {...item.saved?.pFlags}}};
    setBooleanFlag(next.saved.pFlags, 'pinned_to_top', pinned);
    return next;
  }
});
