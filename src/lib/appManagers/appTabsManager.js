import { MOUNT_CLASS_TO } from '@config/debug';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
export class AppTabsManager {
    constructor() {
        this.onTabStateChange = () => { };
        this.tabs = new Map();
    }
    start() {
        const port = MTProtoMessagePort.getInstance();
        port.addEventListener('tabState', (state, source) => {
            const tab = this.tabs.get(source);
            tab.state = state;
            this.onTabStateChange();
            port.invokeVoid('tabsUpdated', this.getTabs().map(({ state }) => state));
        });
    }
    hasTabs() {
        return this.tabs.size > 0;
    }
    getTabs() {
        return [...this.tabs.values()].filter((tab) => !!tab.state);
    }
    addTab(source) {
        const tab = {
            source,
            state: undefined
        };
        this.tabs.set(source, tab);
        this.onTabStateChange();
    }
    deleteTab(source) {
        this.tabs.delete(source);
        this.onTabStateChange();
        MTProtoMessagePort.getInstance().invokeVoid('tabsUpdated', this.getTabs().map(({ state }) => state));
    }
}
const appTabsManager = new AppTabsManager();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.appTabsManager = appTabsManager);
export default appTabsManager;
