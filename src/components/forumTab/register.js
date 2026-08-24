export class Register {
    constructor() {
        this.entries = [];
    }
    addEntry(entry) {
        this.entries.push(entry);
    }
    hasEntryFor(value) {
        return this.entries.some(entry => entry.check(value));
    }
    getEntry(value) {
        for (const entry of this.entries) {
            if (entry.check(value)) {
                return entry.payload;
            }
        }
    }
}
