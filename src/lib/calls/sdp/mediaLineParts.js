class SDPMediaLineParts {
    #type;
    #port;
    #protocol;
    #ids;

    constructor(type, port, protocol, ids) {
        this.#type = type;
        this.#port = port;
        this.#protocol = protocol;
        this.#ids = ids;
    }
    get type() {
        return this.#type;
    }
    get port() {
        return this.#port;
    }
    get protocol() {
        return this.#protocol;
    }
    get ids() {
        return this.#ids;
    }
    toString() {
        return this.type + ' ' + this.port + ' ' + this.protocol + ' ' + this.ids.join(' ');
    }
}
export default SDPMediaLineParts;
