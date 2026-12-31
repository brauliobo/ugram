export class SequentialCursorFetcher {
    constructor(fetcher) {
        this.fetcher = fetcher;
        this.fetchedItemsCount = 0;
        this.neededCount = 0;
        this.isFetching = false;
        this.needToFetchMore = false;
        this.generation = 0;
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
        this.generation++;
        this.fetchedItemsCount = 0;
        this.neededCount = 0;
        this.isFetching = false;
        this.needToFetchMore = false;
        this.cursor = undefined;
    }
    triggerFetching() {
        if (this.isFetching)
            return;
        const generation = this.generation;
        this.isFetching = true;
        this.fetchUntilNeededCount(generation).catch(() => { }).finally(() => {
            if (this.generation === generation) {
                this.isFetching = false;
            }
        });
    }
    async fetchUntilNeededCount(generation) {
        while (this.generation === generation && (this.fetchedItemsCount < this.neededCount || this.needToFetchMore)) {
            const { cursor, count, totalCount } = await this.fetcher(this.cursor);
            if (this.generation !== generation)
                return;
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
