import splitStringByLimitWithRest from '@helpers/string/splitStringByLimitWithRest';
class SDPAttributeInner {
    #key;
    #lines;
    #prefix;
    #nestedMap;
    #missed;
    #keys;

    constructor(key, lines, prefix = ':', missed = false) {
        this.#key = key;
        this.#lines = lines;
        this.#prefix = prefix;
        this.#missed = missed;
        this.#nestedMap = missed ? new Map() : null;
        this.#keys = missed ? [] : null;
    }
    get lines() {
        return this.#lines;
    }
    get value() {
        return this.#missed || !this.lines.length ? null : this.lines[0];
    }
    get exists() {
        return !this.#missed;
    }
    get key() {
        return this.#key;
    }
    get keys() {
        SDPAttributeInner.fill(this);
        return this.#keys;
    }
    forEach(callback) {
        SDPAttributeInner.fill(this);
        this.#nestedMap.forEach(callback);
    }
    get(key) {
        SDPAttributeInner.fill(this);
        return this.#nestedMap.get(key) || new SDPAttributeInner(key, [], ':', true);
    }
    static fill(attribute) {
        if (attribute.#nestedMap !== null) {
            return;
        }
        const map = new Map();
        attribute.lines.forEach((str) => {
            const [key, rest] = splitStringByLimitWithRest(str, attribute.#prefix, 1);
            const values = map.get(key) || [];
            map.set(key, [...values, rest || '']);
        });
        const nestedMap = attribute.#nestedMap = SDPAttributeInner.makeAttributes(map);
        attribute.#keys = Array.from(nestedMap.keys());
    }
    static makeAttributes(innerParts) {
        const out = new Map();
        innerParts.forEach((lines, key) => {
            out.set(key, new SDPAttributeInner(key, lines));
        });
        return out;
    }
}
export default SDPAttributeInner;
