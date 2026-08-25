export class RequestSynchronizer {
    constructor() {
        this.ongoingRequests = new Map();
    }
    async performRequest(key, requestFn) {
        let request = this.ongoingRequests.get(key);
        if(!request)
            this.ongoingRequests.set(key, request = requestFn());
        const result = await request;
        this.ongoingRequests.delete(key);
        return result;
    }
}
