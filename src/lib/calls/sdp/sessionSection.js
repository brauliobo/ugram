class SDPSessionSection {
    #lines;
    #sessionId;

    constructor(lines) {
        this.#lines = lines;
        this.#sessionId = lines.filter((line) => line.key === 'o').map((line) => line.value.split(' ')[1])[0];
    }
    get lines() {
        return this.#lines;
    }
    get sessionId() {
        return this.#sessionId;
    }
}
export default SDPSessionSection;
