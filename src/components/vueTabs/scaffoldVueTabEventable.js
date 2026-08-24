import EventListenerBase from '@helpers/eventListenerBase';
import noop from '@helpers/noop';
import { scaffoldVueTab } from '@components/vueTabs/scaffoldVueTab';
export function scaffoldVueTabEventable(args) {
    const Scaffolded = scaffoldVueTab(args);
    return class extends Scaffolded {
        constructor() {
            super(...arguments);
            this.eventListener = new EventListenerBase();
        }
        onClose() {
            // @ts-ignore EventListenerBase's variadic generic cannot infer zero-argument events.
            this.eventListener.dispatchEvent('close');
            super.onClose();
        }
        onCloseAfterTimeout() {
            super.onCloseAfterTimeout();
            // @ts-ignore EventListenerBase's variadic generic cannot infer zero-argument events.
            const results = this.eventListener.dispatchResultableEvent('destroy');
            // @ts-ignore EventListenerBase's variadic generic cannot infer the event argument tuple.
            this.eventListener.dispatchEvent('destroyAfter', Promise.all(results).then(noop, noop));
            this.eventListener.cleanup();
        }
    };
}
