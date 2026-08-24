import bytesModPow from '@helpers/bytes/bytesModPow';
import bytesFromHex from '@helpers/bytes/bytesFromHex';
export default function rsaEncrypt(bytes, publicKey) {
    return bytesModPow(bytes, bytesFromHex(publicKey.exponent), bytesFromHex(publicKey.modulus));
}
