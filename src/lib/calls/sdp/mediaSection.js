import SDPAttributes from '@lib/calls/sdp/attributes';
class SDPMediaSection {
    #lines;
    #mediaLine;
    #attributes;
    #direction;

    constructor(lines) {
        this.#lines = lines;
        this.#mediaLine = lines[0];
        this.#attributes = null;
        this.#direction = null;
    }
    get lines() {
        return this.#lines;
    }
    get mediaLine() {
        return this.#mediaLine;
    }
    get mediaLineParts() {
        return this.#mediaLine.mediaLineParts;
    }
    get mediaType() {
        return this.mediaLineParts.type;
    }
    get direction() {
        if (!this.#direction) {
            const attributes = this.attributes;
            let direction;
            if (attributes.get('sendonly').exists)
                direction = 'sendonly';
            else if (attributes.get('recvonly').exists)
                direction = 'recvonly';
            else if (attributes.get('inactive').exists)
                direction = 'inactive';
            else
                direction = 'sendrecv';
            this.#direction = direction;
        }
        return this.#direction;
    }
    get isSending() {
        return this.direction === 'sendrecv' || this.direction === 'sendonly';
    }
    get isReceiving() {
        return this.direction === 'sendrecv' || this.direction === 'recvonly';
    }
    get attributes() {
        this.#attributes ||= new SDPAttributes(this.lines);
        return this.#attributes;
    }
    get mid() {
        return this.attributes.get('mid').value;
    }
    lookupAttributeKeys(keys) {
        const out = {};
        for (const key in keys) {
            const result = this.attributes.get(key);
            // @ts-ignore
            const resultShouldBeArray = !keys[key];
            if (!result) {
                out[key] = resultShouldBeArray ? [] : undefined;
            }
            else {
                out[key] = resultShouldBeArray ? result.lines : result.value;
            }
        }
        return out;
    }
}
export default SDPMediaSection;
