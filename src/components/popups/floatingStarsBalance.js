import bigInt from 'big-integer';
import backend from '@backend';
import {CurrencyAmountKind} from '@backend/model';
import {mountVueRegion, VueRegionMode} from '@/vue';
import FloatingStarsBalanceComponent from '@components/popups/FloatingStarsBalance.vue';
import paymentsWrapCurrencyAmount, {
  formatNanoton,
  parseNanotonFromDecimal
} from '@helpers/paymentsWrapCurrencyAmount';

export {FloatingStarsBalanceComponent};

export function FloatingStarsBalance(props = {}) {
  const host = document.createElement('div');
  host.style.display = 'contents';
  const mounted = mountVueRegion({
    mode: VueRegionMode.PURE_VAPOR,
    component: FloatingStarsBalanceComponent,
    target: host,
    props: {
      ton: !!props.ton,
      extraClass: props.class || ''
    }
  });
  props.middleware?.onClean?.(() => mounted.unmount());
  host.unmount = () => mounted.unmount();
  return host;
}

export function formatGiftTon(amount) {
  return `${formatNanoton(amount, 9)} GRAM`;
}

export function sanitizeStarGiftPriceInput(value, ton) {
  let clean = String(value ?? '').replace(/,/g, '.');
  const parts = clean.split('.');
  if(parts.length > 2) {
    clean = `${parts[0]}.${parts.slice(1).join('')}`;
  }
  clean = clean.replace(/[^0-9.]/g, '');
  if(!ton) {
    clean = clean.replace(/\./g, '');
  }
  return ton ? clean.replace(/(\.\d{9})\d+$/, '$1') : clean;
}

export function formatStarGiftApproxUsd(valueStr, ton, limits) {
  if(ton) {
    const float = Number(valueStr) || 0;
    const usd = limits.tonUsdRate * float;
    return `≈${paymentsWrapCurrencyAmount(usd * 100, 'USD')}`;
  }
  const value = Number(valueStr) || 0;
  const usd = limits.starsUsdSellRate * value;
  return `≈${paymentsWrapCurrencyAmount(usd * 100, 'USD')}`;
}

export function validateStarGiftPrice(valueStr, ton, limits) {
  if(!valueStr) return undefined;
  if(ton) {
    const nanoton = parseNanotonFromDecimal(valueStr);
    if(nanoton.lt(limits.minTon)) {
      return ['StarGiftMinSellAmountTon', [formatNanoton(limits.minTon)]];
    }
    if(nanoton.gt(limits.maxTon)) {
      return ['StarGiftMaxSellAmountTon', [formatNanoton(limits.maxTon)]];
    }
    return undefined;
  }
  const value = +valueStr;
  if(value < limits.minStars) {
    return ['StarGiftMinSellAmountStars', [limits.minStars]];
  }
  if(value > limits.maxStars) {
    return ['StarGiftMaxSellAmountStars', [limits.maxStars]];
  }
  return undefined;
}

export function buildStarsOrTonAmount(valueStr, ton) {
  if(ton) {
    return backend.model.input.currencyAmount({
      kind: CurrencyAmountKind.TON,
      amount: parseNanotonFromDecimal(valueStr).toString()
    });
  }
  return backend.model.input.currencyAmount({
    kind: CurrencyAmountKind.STARS,
    amount: +valueStr,
    nanos: 0
  });
}

export function computeAfterCommission(rawAmount, ton, limits) {
  if(ton) {
    const nanoton = bigInt(String(rawAmount || '0'));
    const commissionPermille = Math.round(limits.giftResaleTonCommission * 1000);
    return formatNanoton(nanoton.multiply(commissionPermille).divide(1000).toString(), 2);
  }
  return Math.floor(Number(rawAmount || 0) * limits.giftResaleStarsCommission);
}
