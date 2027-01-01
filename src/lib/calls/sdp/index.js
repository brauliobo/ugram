class SDP {
    #session;
    #media;

    constructor(session, mediaSections) {
        this.#session = session;
        this.#media = mediaSections;
    }
    get session() {
        return this.#session;
    }
    get media() {
        return this.#media;
    }
    get bundle() {
        const bundleLine = this.session.lines.find((line) => { var _a; return ((_a = line.parsed) === null || _a === void 0 ? void 0 : _a.key) === 'group'; });
        return bundleLine.value.split(' ').slice(1);
    }
    toString() {
        return this.session.lines
            .concat(...this.media.map((section) => section.lines))
            .map((line) => line.toString()).join('\r\n') + '\r\n';
    }
}
export default SDP;
