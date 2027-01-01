class UniqueNumberGenerator {
    #set;
    #min;
    #max;

    constructor(min, max) {
        this.#set = new Set();
        this.#min = min;
        this.#max = max;
    }
    generate() {
        const min = this.#min;
        const max = this.#max;
        const set = this.#set;
        const maxTries = max - min + 1;
        let value = Math.floor(min + maxTries * Math.random()), _try = 0;
        while (set.has(value)) {
            if (value < max) {
                ++value;
            }
            else {
                value = min;
            }
            if (++_try >= maxTries) {
                return null;
            }
        }
        set.add(value);
        return value;
    }
    add(value) {
        this.#set.add(value);
    }
}
export default UniqueNumberGenerator;
