import SDPAttributeInner from '@lib/calls/sdp/attributeInner';
class SDPAttributes {
    #lines;
    #attributes;

    constructor(lines) {
        this.#lines = lines;
        this.#attributes = new Map();
        SDPAttributes.fillAttributes(this);
    }
    get(key) {
        return this.#attributes.get(key) || new SDPAttributeInner(key, [], ' ', true);
    }
    static fillAttributes(attributes) {
        const attributesMap = new Map();
        attributes.#lines.forEach((line) => {
            if (line.key === 'a') {
                const { key, value } = line.parsed;
                let linesArray = attributesMap.get(key);
                if (!linesArray) {
                    linesArray = [];
                    attributesMap.set(key, linesArray);
                }
                linesArray.push(value || '');
            }
        });
        attributesMap.forEach((linesArray, key) => {
            attributes.#attributes.set(key, new SDPAttributeInner(key, linesArray, ' ', false));
        });
    }
}
export default SDPAttributes;
