export class SequentialCursorFetcher {
    constructor(fetcher) {
        this.fetcher = fetcher;
        this.fetchedItemsCount = 0;
        this.neededCount = 0;
        this.isFetching = false;
        this.needToFetchMore = false;
    }
    fetchUntil(neededCount, currentCount) {
        this.neededCount = Math.max(this.neededCount, neededCount);
        if (typeof currentCount !== 'undefined')
            this.fetchedItemsCount = currentCount;
        this.triggerFetching();
    }
    tryToFetchMore() {
        this.needToFetchMore = true;
        this.triggerFetching();
    }
    setFetchedItemsCount(count) {
        this.fetchedItemsCount = count;
    }
    setNeededCount(count) {
        this.neededCount = count;
    }
    setCursor(cursor) {
        this.cursor = cursor;
    }
    reset() {
        this.fetchedItemsCount = 0;
        this.neededCount = 0;
        this.isFetching = false;
        this.cursor = undefined;
    }
    triggerFetching() {
        if (this.isFetching)
            return;
        this.isFetching = true;
        this.fetchUntilNeededCount().catch(() => { }).finally(() => {
            this.isFetching = false;
        });
    }
    async fetchUntilNeededCount() {
        while (this.fetchedItemsCount < this.neededCount || this.needToFetchMore) {
            const { cursor, count, totalCount } = await this.fetcher(this.cursor);
            this.needToFetchMore = false;
            if (count === 0)
                break;
            this.cursor = cursor;
            if (totalCount !== undefined)
                this.fetchedItemsCount = totalCount;
            else
                this.fetchedItemsCount += count;
        }
    }
}
