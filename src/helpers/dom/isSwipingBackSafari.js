import { IS_MOBILE_SAFARI } from '@environment/userAgent';
export default function isSwipingBackSafari(e) {
  const touch = e.pointerType === 'touch' ? e : e.touches?.[0];
  return IS_MOBILE_SAFARI && touch?.clientX < 30;
}
