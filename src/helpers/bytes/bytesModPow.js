import { bigIntFromBytes, bigIntToBytes } from '@helpers/bigInt/bigIntConversion';
export default function bytesModPow(bytes, exp, mod) {
    const bytesBigInt = bigIntFromBytes(bytes);
    const expBigInt = bigIntFromBytes(exp);
    const modBigInt = bigIntFromBytes(mod);
    const resBigInt = bytesBigInt.modPow(expBigInt, modBigInt);
    return bigIntToBytes(resBigInt);
}
