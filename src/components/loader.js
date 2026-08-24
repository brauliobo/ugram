import ProgressivePreloader from '@components/preloader';
export default class Loader {
    constructor(options) {
        this.options = options;
        this.preloader = options.preloader || new ProgressivePreloader({
            cancelable: false,
            attachMethod: 'prepend'
        });
    }
    init() {
    }
    load() {
    }
}
