export class MTAuthKey {
    /**
     * @param key uint8[256]
     * @param id little-endian
     * @param expiresAt timestamp
     */
    constructor(key, id, expiresAt) {
        this.key = key;
        this.id = id;
        this.expiresAt = expiresAt;
    }
}
