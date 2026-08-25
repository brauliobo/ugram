import { bigIntFromBytes, bigIntToBytes } from '@helpers/bigInt/bigIntConversion';
import addPadding from '@helpers/bytes/addPadding';
import bufferConcats from '@helpers/bytes/bufferConcats';
import subtle from '@lib/crypto/subtle';
const COUNTER_LENGTH = 16;
export default class CTR {
    constructor(mode, cryptoKey, counter) {
        this.mode = mode;
        this.cryptoKey = cryptoKey;
        this.queue = [];
        this.counter = bigIntFromBytes(counter);
    }
    async update(data) {
        return new Promise((resolve) => {
            this.queue.push({ data, resolve });
            this.release();
        });

    }
    async release() {
        if (this.releasing) {
            return;
        }
        this.releasing = true;
        while (this.queue.length) {
            const { data, resolve } = this.queue.shift();
            resolve(await this._update(data));
        }
        this.releasing = false;

    }
    async perform(data) {
        const arrayBuffer = await subtle[this.mode]({
            name: 'AES-CTR',
            counter: addPadding(bigIntToBytes(this.counter), COUNTER_LENGTH, true, true, true),
            length: 128
        }, this.cryptoKey, data);
        return arrayBuffer;

    }
    async _update(data) {
        let toEncrypt = data;
        let head /* , tail: Uint8Array */;
        if (this.leftLength) {
            // const leftLength = this.encLeft.byteLength;
            const leftLength = this.leftLength;
            const leftLength2 = COUNTER_LENGTH - leftLength;
            // const left = this.encLeft.concat(toEncrypt.slice(0, leftLength2));
            const left = bufferConcats(new Uint8Array(leftLength), toEncrypt.slice(0, leftLength2));
            const performed = await this.perform(left);
            head = new Uint8Array(performed.slice(leftLength));
            toEncrypt = toEncrypt.slice(leftLength2);
            this.counter = this.counter.add(1);
        }
        const tail = new Uint8Array(await this.perform(toEncrypt));
        const result = head ? bufferConcats(head, tail) : tail;
        let length = toEncrypt.length;
        const leftAfter = length % COUNTER_LENGTH;
        length -= leftAfter;
        const a = length / COUNTER_LENGTH;
        this.counter = this.counter.add(a);
        this.leftLength = leftAfter || undefined;
        // this.encLeft = leftAfter ? toEncrypt.slice(-leftAfter) : undefined;
        return result;

    }
}
