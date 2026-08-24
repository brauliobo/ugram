var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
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
    fetchUntilNeededCount() {
        return __awaiter(this, void 0, void 0, function* () {
            while (this.fetchedItemsCount < this.neededCount || this.needToFetchMore) {
                const { cursor, count, totalCount } = yield this.fetcher(this.cursor);
                this.needToFetchMore = false;
                if (count === 0)
                    break;
                this.cursor = cursor;
                if (totalCount !== undefined)
                    this.fetchedItemsCount = totalCount;
                else
                    this.fetchedItemsCount += count;
            }
        });
    }
}
