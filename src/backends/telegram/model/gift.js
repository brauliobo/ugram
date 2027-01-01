import {fromMessage, fromWebPage, wrap} from '@appManagers/utils/gifts/readGift';
import {GiftKind} from '@backend/model/kinds.js';
import {getCollectibleName} from '@appManagers/utils/gifts/getCollectibleName';
import getStarGiftMessageTextDetails from '@appManagers/utils/gifts/getStarGiftMessageTextDetails';
import getStarGiftSendPolicy from '@appManagers/utils/gifts/getStarGiftSendPolicy';
import {inputStarGiftEquals} from '@appManagers/utils/gifts/inputStarGiftEquals';
import {updateStarGift} from '@appManagers/utils/gifts/updateStarGift';
import setBooleanFlag from '@helpers/object/setBooleanFlag';
import {refPeerId} from './values';

const mapUpgradePrice = (price) => ({date: price.date, upgradeStars: price.upgrade_stars});

const GIFT_KIND_MAP = Object.freeze({
  starGift: GiftKind.REGULAR,
  starGiftUnique: GiftKind.UNIQUE
});

export default Object.freeze({
  wrap,
  fromMessage,
  fromWebPage,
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
  isSingleUserOption: (option) => !!option && option.users === 1,
  isOptionExtended: (option) => !!option?.pFlags?.extended,
  collectibleName: getCollectibleName,
  sendPolicy: (gift, disallowedGifts) => getStarGiftSendPolicy(gift, disallowedGifts?.pFlags),
  isSaved: (saved) => !!saved?.pFlags,
  messageTextDetails: getStarGiftMessageTextDetails,
  equalsInput: inputStarGiftEquals,
  applyUpdate: updateStarGift,
  withSavedPinned: (item, pinned) => {
    const next = {...item, saved: {...item.saved, pFlags: {...item.saved?.pFlags}}};
    setBooleanFlag(next.saved.pFlags, 'pinned_to_top', pinned);
    return next;
  },
  details: (gift) => gift && {
    burned: !!gift.pFlags?.burned,
    giftId: gift.gift_id,
    ownerPeerId: refPeerId(gift.owner_id),
    availability: gift.availability_total === undefined ? undefined : {
      remains: gift.availability_remains,
      total: gift.availability_total
    },
    upgradeStars: gift.upgrade_stars,
    convertStars: gift.convert_stars,
    value: gift.value_amount === undefined ? undefined : {amount: +gift.value_amount, currency: gift.value_currency},
    offerMinStars: gift.offer_min_stars,
    resellMinStars: gift.resell_min_stars,
    lockedUntil: gift.locked_until_date,
    lastSaleDate: gift.last_sale_date,
    auctionSlug: gift.auction_slug,
    craftChancePermille: gift.craft_chance_permille
  },
  savedDetails: (saved) => saved && {
    fromPeerId: refPeerId(saved.from_id),
    messageId: saved.msg_id,
    collectionIds: saved.collection_id,
    upgradeStars: saved.upgrade_stars,
    convertStars: saved.convert_stars,
    transferStars: saved.transfer_stars,
    refunded: !!saved.pFlags.refunded,
    canResellAt: saved.can_resell_at,
    canExportAt: saved.can_export_at,
    canTransferAt: saved.can_transfer_at,
    prepaidUpgradeHash: saved.prepaid_upgrade_hash
  },
  collectionId: (collection) => collection?.collection_id,
  backdropColors: (attribute) => attribute && {
    center: attribute.center_color,
    edge: attribute.edge_color,
    pattern: attribute.pattern_color
  },
  giveawayStatus: (info) => info && {
    startDate: info.start_date,
    finishDate: info.finish_date,
    joinedTooEarlyDate: info.joined_too_early_date,
    disallowedChatId: info.admin_disallowed_chat_id,
    disallowedCountry: info.disallowed_country,
    giftCodeSlug: info.gift_code_slug,
    activatedCount: info.activated_count
  },
  checkedCodeDetails: (code) => code && {
    fromPeerId: refPeerId(code.from_id),
    toPeerId: refPeerId(code.to_id),
    usedAt: code.used_date
  },
  valueDetails: (info) => info && {
    value: info.value,
    currency: info.currency,
    fragmentListedUrl: info.fragment_listed_url || '',
    listedCount: info.listed_count || 0,
    fragmentListedCount: info.fragment_listed_count || 0,
    initialSaleDate: info.initial_sale_date,
    initialSaleStars: info.initial_sale_stars,
    initialSalePrice: info.initial_sale_price,
    lastSaleDate: info.last_sale_date,
    lastSalePrice: info.last_sale_price,
    floorPrice: info.floor_price,
    averagePrice: info.average_price
  },
  auctionStateDetails: (result) => result && {
    gift: result.gift,
    state: result.state ? {
      finished: result.state._ === 'starGiftAuctionStateFinished',
      minBid: result.state.min_bid_amount,
      version: result.state.version,
      startDate: result.state.start_date,
      endDate: result.state.end_date,
      giftsLeft: result.state.gifts_left,
      nextRoundAt: result.state.next_round_at
    } : undefined,
    userState: result.user_state ? {
      acquired: result.user_state.acquired_count,
      bidAmount: result.user_state.bid_amount
    } : undefined
  },
  upgradePreviewDetails: (preview) => preview && {
    prices: preview.prices.map(mapUpgradePrice),
    nextPrices: preview.next_prices.map(mapUpgradePrice)
  }
});
