import bigInt from 'big-integer';
import { longBigInt, ulongBigInt } from '@helpers/bigInt/bigIntConstants';
export function bigIntFromBytes(bytes, base = 256) {
    return bigInt.fromArray(bytes instanceof Uint8Array ? [...bytes] : bytes, base);
}
export function bigIntToBytes(bigInt) {
    return new Uint8Array(bigInt.toArray(256).value);
}
export function bigIntToSigned(bigInt) {
    return bigInt.greater(longBigInt) ? bigInt.minus(ulongBigInt) : bigInt;
}
export function bigIntToUnsigned(bigInt) {
    return bigInt.isNegative() ? ulongBigInt.add(bigInt) : bigInt;
}
