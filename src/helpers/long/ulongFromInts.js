import bigInt from 'big-integer';
import intToUint from '@helpers/number/intToUint';
export default function ulongFromInts(high, low) {
    high = intToUint(high), low = intToUint(low);
    return bigInt(high).shiftLeft(32).add(bigInt(low));
}
