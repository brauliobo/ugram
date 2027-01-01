class SDPAttributeSplitted {
    #key;
    #value;

    // key = 'ssrc-group', value = 'SIM 1 2 3'
    constructor(key, value) {
        this.#key = key;
        this.#value = value;
    }
    get key() {
        return this.#key;
    }
    get value() {
        return this.#value;
    }
}
export default SDPAttributeSplitted;
