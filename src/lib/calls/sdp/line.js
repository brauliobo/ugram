import splitStringByLimitWithRest from '@helpers/string/splitStringByLimitWithRest';
import SDPAttributeSplitted from '@lib/calls/sdp/attributeSplitted';
import SDPMediaLineParts from '@lib/calls/sdp/mediaLineParts';
class SDPLine {
    #key;
    #value;
    #mediaLineParts;
    #parsed;

    // key = 'a', value = 'ssrc-group:SIM 1 2 3'
    constructor(key, value) {
        this.#key = key;
        if (typeof (value) === 'string') {
            this.#value = value;
            if (key === 'm') {
                const splitted = value.split(' ');
                this.#mediaLineParts = new SDPMediaLineParts(splitted[0], splitted[1], splitted[2], splitted.slice(3));
            }
            else {
                if (key === 'a') {
                    const result = splitStringByLimitWithRest(value, ':', 1);
                    value = result[0];
                    this.#parsed = result.length === 1 ? new SDPAttributeSplitted(value, null) : new SDPAttributeSplitted(value, result[1]);
                }
            }
        }
        else {
            if (value instanceof SDPMediaLineParts) {
                this.#mediaLineParts = value;
                this.#value = value.toString();
            }
            else if (value instanceof SDPAttributeSplitted) {
                this.#parsed = value;
                this.#value = value.value ? `${value.key}:${value.value}` : value.key;
            }
        }
    }
    get key() {
        return this.#key;
    }
    get value() {
        return this.#value;
    }
    get parsed() {
        return this.#parsed;
    }
    get mediaLineParts() {
        return this.#mediaLineParts;
    }
    toString() {
        return `${this.key}=${this.value}`;
    }
}
export default SDPLine;
