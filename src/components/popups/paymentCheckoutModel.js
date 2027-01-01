import {detectUnifiedCardBrand} from '@helpers/cards/cardBrands';

export const SUPPORTED_NATIVE_PROVIDERS = new Set(['stripe', 'smartglocal']);
const PAYMENT_ICONS = new Set(['amex', 'card', 'diners', 'discover', 'jcb', 'mastercard', 'visa', 'unionpay', 'mir', 'logo']);

export function getPaymentBrandIconPath(brand) {
  if(!PAYMENT_ICONS.has(brand)) return;
  return `assets/img/${brand}.svg`;
}

export function getCardDetailsInfo(card) {
  let brand;
  let title;
  let icon;
  if('title' in card) {
    brand = card.title.split(' ').shift();
    title = card.title;
    icon = card.icon;
  } else {
    brand = detectUnifiedCardBrand(card.cardNumber);
    title = `${brand} *${card.cardNumber.split(' ').pop()}`;
  }
  return {brand, title, icon};
}
