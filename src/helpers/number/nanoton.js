import bigInt from 'big-integer';

const NANOTON_DECIMALS = 9;

export function formatNanoton(amount, maxDecimals = 2, withThousandsSep = true) {
  let amountStr = String(amount);
  let negative = false;
  if(amountStr.startsWith('-')) {
    negative = true;
    amountStr = amountStr.slice(1);
  }
  // pad if needed
  if(amountStr.length < NANOTON_DECIMALS) {
    amountStr = amountStr.padStart(NANOTON_DECIMALS, '0');
  }
  let intPart = amountStr.slice(0, amountStr.length - NANOTON_DECIMALS) || '0';
  const fracPart = amountStr.slice(-NANOTON_DECIMALS).padEnd(NANOTON_DECIMALS, '0');
  // take decimals of fraction, with rounding
  let frac2 = fracPart.slice(0, maxDecimals);
  const nextDigit = fracPart.length > maxDecimals ? parseInt(fracPart[maxDecimals], 10) : 0;
  if(nextDigit >= 5) {
    const asNum = parseInt(frac2, 10) + 1;
    if(asNum >= Math.pow(10, maxDecimals)) {
      intPart = bigInt(intPart).plus(1).toString();
      frac2 = '00';
    } else {
      frac2 = asNum.toString().padStart(2, '0');
    }
  }
  let res = '';
  if(negative) res += '-';
  if(withThousandsSep) {
    res += intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  } else {
    res += intPart;
  }
  if(maxDecimals > 0) {
    frac2 = frac2.replace(/0+$/, '');
    if(frac2) {
      res += '.' + frac2;
    }
  }
  return res;
}

export function nanotonToJsNumber(nanoton) {
  return Number(formatNanoton(nanoton, NANOTON_DECIMALS, false));
}

export function parseNanotonFromDecimal(decimal) {
  const [int, frac = '0'] = decimal.split('.');
  const intPart = int + '0'.repeat(NANOTON_DECIMALS);
  const fracPart = frac.padEnd(NANOTON_DECIMALS, '0').slice(0, NANOTON_DECIMALS);
  return bigInt(intPart).plus(bigInt(fracPart));
}
