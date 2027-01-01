import {
  InvoiceKind,
  PaymentCredentialsKind,
  StorePaymentKind
} from '@backend/model/input.js';
import {CurrencyAmountKind} from '@backend/model/kinds.js';

export function storePayment(spec) {
  if(!spec || !spec.kind) {
    throw new Error('storePayment requires a neutral spec with kind');
  }
  switch(spec.kind) {
    case StorePaymentKind.PREMIUM_GIFT_CODE: {
      const out = {
        _: 'inputStorePaymentPremiumGiftCode',
        users: spec.peerIds || [],
        currency: spec.currency,
        amount: spec.amount
      };
      if(spec.boostPeer !== undefined) out.boost_peer = spec.boostPeer;
      if(spec.boostPeerId !== undefined) out.boostPeerId = spec.boostPeerId;
      if('message' in spec) out.message = spec.message;
      return out;
    }
    case StorePaymentKind.PREMIUM_GIVEAWAY:
      return {
        _: 'inputStorePaymentPremiumGiveaway',
        pFlags: {
          only_new_subscribers: spec.onlyNewSubscribers || undefined,
          winners_are_visible: spec.winnersAreVisible || undefined
        },
        ...(spec.boostPeer !== undefined ? {boost_peer: spec.boostPeer} : {}),
        ...(spec.boostPeerId !== undefined ? {boostPeerId: spec.boostPeerId} : {}),
        ...(spec.additionalPeers !== undefined ? {additional_peers: spec.additionalPeers} : {}),
        ...(spec.additionalPeerIds !== undefined ? {additionalPeerIds: spec.additionalPeerIds} : {}),
        countries_iso2: spec.countriesIso2,
        prize_description: spec.prizeDescription,
        random_id: spec.randomId,
        until_date: spec.untilDate,
        currency: spec.currency,
        amount: spec.amount
      };
    case StorePaymentKind.STARS_GIVEAWAY:
      return {
        _: 'inputStorePaymentStarsGiveaway',
        pFlags: {
          only_new_subscribers: spec.onlyNewSubscribers || undefined,
          winners_are_visible: spec.winnersAreVisible || undefined
        },
        stars: spec.stars,
        ...(spec.boostPeer !== undefined ? {boost_peer: spec.boostPeer} : {}),
        ...(spec.boostPeerId !== undefined ? {boostPeerId: spec.boostPeerId} : {}),
        ...(spec.additionalPeers !== undefined ? {additional_peers: spec.additionalPeers} : {}),
        ...(spec.additionalPeerIds !== undefined ? {additionalPeerIds: spec.additionalPeerIds} : {}),
        countries_iso2: spec.countriesIso2,
        prize_description: spec.prizeDescription,
        random_id: spec.randomId,
        until_date: spec.untilDate,
        currency: spec.currency,
        amount: spec.amount,
        users: spec.users
      };
    case StorePaymentKind.STARS_GIFT:
      return {
        _: 'inputStorePaymentStarsGift',
        user_id: spec.peerId,
        stars: spec.stars,
        currency: spec.currency,
        amount: spec.amount
      };
    case StorePaymentKind.STARS_TOPUP:
      return {
        _: 'inputStorePaymentStarsTopup',
        stars: spec.stars,
        currency: spec.currency,
        amount: spec.amount
      };
    default:
      throw new Error(`Unknown storePayment kind: ${spec.kind}`);
  }
}

export function invoice(spec) {
  if(!spec || !spec.kind) {
    throw new Error('invoice requires a neutral spec with kind');
  }
  switch(spec.kind) {
    case InvoiceKind.CHAT_INVITE_SUBSCRIPTION:
      return {
        _: 'inputInvoiceChatInviteSubscription',
        hash: spec.hash
      };
    case InvoiceKind.PREMIUM_GIFT_CODE:
      return {
        _: 'inputInvoicePremiumGiftCode',
        purpose: spec.purpose?._ ? spec.purpose : storePayment(spec.purpose),
        option: spec.option
      };
    case InvoiceKind.PREMIUM_GIFT_STARS:
      return {
        _: 'inputInvoicePremiumGiftStars',
        user_id: spec.peerId,
        months: spec.months,
        message: spec.message
      };
    case InvoiceKind.STAR_GIFT: {
      const pFlags = {};
      if(spec.hideName) pFlags.hide_name = true;
      if(spec.includeUpgrade) pFlags.include_upgrade = true;
      return {
        _: 'inputInvoiceStarGift',
        pFlags,
        ...(spec.peer !== undefined ? {peer: spec.peer} : {}),
        ...(spec.peerId !== undefined ? {peerId: spec.peerId} : {}),
        gift_id: spec.giftId,
        message: spec.message
      };
    }
    case InvoiceKind.STAR_GIFT_AUCTION_BID: {
      const out = {
        _: 'inputInvoiceStarGiftAuctionBid',
        pFlags: {
          hide_name: spec.hideName || undefined,
          update_bid: spec.updateBid || undefined
        },
        gift_id: spec.giftId,
        bid_amount: String(spec.bidAmount)
      };
      if(spec.peer !== undefined) out.peer = spec.peer;
      if(spec.peerId !== undefined) out.peerId = spec.peerId;
      if('message' in spec) out.message = spec.message;
      return out;
    }
    case InvoiceKind.STAR_GIFT_PREPAID_UPGRADE:
      return {
        _: 'inputInvoiceStarGiftPrepaidUpgrade',
        ...(spec.peer !== undefined ? {peer: spec.peer} : {}),
        ...(spec.peerId !== undefined ? {peerId: spec.peerId} : {}),
        hash: spec.hash
      };
    case InvoiceKind.STAR_GIFT_RESALE:
      return {
        _: 'inputInvoiceStarGiftResale',
        pFlags: {
          ton: spec.ton || undefined
        },
        slug: spec.slug,
        ...(spec.toPeer !== undefined ? {to_id: spec.toPeer} : {}),
        ...(spec.toPeerId !== undefined ? {toPeerId: spec.toPeerId} : {})
      };
    case InvoiceKind.STAR_GIFT_TRANSFER:
      return {
        _: 'inputInvoiceStarGiftTransfer',
        stargift: spec.savedGiftInput,
        ...(spec.toPeer !== undefined ? {to_id: spec.toPeer} : {}),
        ...(spec.toPeerId !== undefined ? {toPeerId: spec.toPeerId} : {})
      };
    case InvoiceKind.STAR_GIFT_UPGRADE:
      return {
        _: 'inputInvoiceStarGiftUpgrade',
        pFlags: {
          keep_original_details: spec.keepOriginalDetails || undefined
        },
        stargift: spec.savedGiftInput
      };
    case InvoiceKind.STARS:
      return {
        _: 'inputInvoiceStars',
        purpose: spec.purpose?._ ? spec.purpose : storePayment(spec.purpose)
      };
    default:
      throw new Error(`Unknown invoice kind: ${spec.kind}`);
  }
}

export function paymentCredentials(spec) {
  if(!spec || !spec.kind) {
    throw new Error('paymentCredentials requires a neutral spec with kind');
  }
  switch(spec.kind) {
    case PaymentCredentialsKind.SAVED:
      return {
        _: 'inputPaymentCredentialsSaved',
        id: spec.id,
        tmp_password: spec.tmpPassword
      };
    case PaymentCredentialsKind.NEW:
      return {
        _: 'inputPaymentCredentials',
        pFlags: {
          save: spec.save || undefined
        },
        data: {
          _: 'dataJSON',
          data: typeof spec.data === 'string' ? spec.data : JSON.stringify(spec.data)
        }
      };
    default:
      throw new Error(`Unknown paymentCredentials kind: ${spec.kind}`);
  }
}

export function paymentRequestedInfo(spec = {}) {
  const addr = spec.shippingAddress;
  return {
    _: 'paymentRequestedInfo',
    shipping_address: addr ? {
      _: 'postAddress',
      street_line1: addr.streetLine1,
      street_line2: addr.streetLine2,
      city: addr.city,
      state: addr.state,
      country_iso2: addr.countryIso2,
      post_code: addr.postCode
    } : undefined,
    name: spec.name,
    email: spec.email,
    phone: spec.phone
  };
}

export function currencyAmount(spec) {
  if(!spec || !spec.kind) {
    throw new Error('currencyAmount requires a neutral spec with kind');
  }
  switch(spec.kind) {
    case CurrencyAmountKind.TON:
      return {
        _: 'starsTonAmount',
        amount: spec.amount
      };
    case CurrencyAmountKind.STARS:
      return {
        _: 'starsAmount',
        amount: spec.amount,
        nanos: spec.nanos ?? 0
      };
    default:
      throw new Error(`Unknown currencyAmount kind: ${spec.kind}`);
  }
}
