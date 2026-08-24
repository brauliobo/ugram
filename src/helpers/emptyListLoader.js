import ListLoader from '@helpers/listLoader';
export default class EmptyListLoader extends ListLoader {
    constructor() {
        super({
            loadMore: () => {
                return Promise.resolve({ count: 0, items: [] });
            }
        });
        this.loadedAllDown = true;
        this.loadedAllUp = true;
    }
}
