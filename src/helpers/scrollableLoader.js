import safeAssign from '@helpers/object/safeAssign';
export default class ScrollableLoader {
    constructor(options) {
        this.loading = false;
        this.loaded = false;
        safeAssign(this, options);
        options.scrollable.onScrolledBottom = () => {
            this.load();
        };
    }
    load() {
        if (this.loaded) {
            return Promise.resolve();
        }
        if (this.loading) {
            return this.promise;
        }
        this.loading = true;
        this.promise = this.getPromise().then((done) => {
            this.loading = false;
            this.promise = undefined;
            if (done) {
                this.loaded = true;
                this.scrollable.onScrolledBottom = null;
            }
            else {
                this.scrollable.checkForTriggers();
            }
        }, () => {
            this.promise = undefined;
            this.loading = false;
        });
    }
}
