import getPeerId from '@appManagers/utils/peers/getPeerId';

export function wrap(gift, self) {
  if(gift._ === 'starGift') return {type: 'stargift', raw: gift, sticker: gift.sticker};

  const collectibleAttributes = {};
  for(const attr of gift.attributes) {
    switch(attr._) {
      case 'starGiftAttributeModel': collectibleAttributes.model = attr; break;
      case 'starGiftAttributeBackdrop': collectibleAttributes.backdrop = attr; break;
      case 'starGiftAttributePattern': collectibleAttributes.pattern = attr; break;
      case 'starGiftAttributeOriginalDetails': collectibleAttributes.original = attr; break;
    }
  }
  let resellPriceStars, resellPriceTon;
  if(gift.resell_amount) {
    for(const amount of gift.resell_amount) {
      if(amount._ === 'starsAmount') resellPriceStars = amount.amount;
      if(amount._ === 'starsTonAmount') resellPriceTon = amount.amount;
    }
  }
  return {
    type: 'stargift',
    raw: gift,
    sticker: collectibleAttributes.model.document,
    collectibleAttributes,
    resellPriceStars,
    resellPriceTon,
    resellOnlyTon: gift.pFlags.resale_ton_only,
    ownerId: getPeerId(gift.owner_id),
    input: {_: 'inputSavedStarGiftSlug', slug: gift.slug},
    isWearing: self.emoji_status?.slug === gift.slug
  };
}

export function fromMessage(message, self) {
  const {action} = message;
  const regular = action?._ === 'messageActionStarGift';
  if(!regular && action?._ !== 'messageActionStarGiftUnique') return;
  const {gift, pFlags} = action;
  const wrapped = wrap(gift, self);
  const incoming = !regular && pFlags.upgrade ? !!message.pFlags.out : !message.pFlags.out;
  const saved = {
    _: 'savedStarGift',
    pFlags: {
      unsaved: pFlags.saved ? undefined : true,
      can_upgrade: regular ? pFlags.can_upgrade : undefined,
      refunded: pFlags.refunded
    },
    from_id: incoming ? message.peer_id : {_: 'peerUser', user_id: self.id},
    date: message.date,
    gift,
    message: regular ? action.message : wrapped.collectibleAttributes.original?.message,
    msg_id: regular && pFlags.prepaid_upgrade ? action.gift_msg_id : message.id,
    convert_stars: action.convert_stars,
    upgrade_stars: gift.upgrade_stars,
    transfer_stars: action.transfer_stars,
    saved_id: action.saved_id,
    can_transfer_at: action.can_transfer_at,
    can_resell_at: action.can_resell_at,
    drop_original_details_stars: action.drop_original_details_stars,
    prepaid_upgrade_hash: action.prepaid_upgrade_hash
  };
  return Object.assign(wrapped, {
    ownerId: wrapped.ownerId || (incoming ? self.id : message.peerId),
    isIncoming: incoming,
    isConverted: regular && !!pFlags.converted,
    isUpgraded: !regular || !!pFlags.upgraded,
    isUpgradedBySender: regular && action.upgrade_stars !== undefined,
    saved,
    input: {_: 'inputSavedStarGiftUser', msg_id: saved.msg_id}
  });
}

const isGiftAttribute = (attr) => attr._ === 'webPageAttributeUniqueStarGift';

export function fromWebPage(webPage, self) {
  const attribute = webPage.attributes?.find(isGiftAttribute);
  return attribute && wrap(attribute.gift, self);
}
