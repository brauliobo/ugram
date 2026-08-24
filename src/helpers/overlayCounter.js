import { MOUNT_CLASS_TO } from '@config/debug';
import EventListenerBase from '@helpers/eventListenerBase';
export class OverlayCounter extends EventListenerBase {
    constructor() {
        super(...arguments);
        this.overlaysActive = 0;
        this.hasDarkOverlays = 0;
    }
    get isOverlayActive() {
        return this.overlaysActive > 0;
    }
    set isOverlayActive(value) {
        this.overlaysActive += value ? 1 : -1;
        this.dispatchEvent('change', this.isOverlayActive);
    }
    get isDarkOverlayActive() {
        return this.hasDarkOverlays > 0;
    }
    set isDarkOverlayActive(value) {
        this.hasDarkOverlays += value ? 1 : -1;
        this.isOverlayActive = value;
    }
}
const overlayCounter = new OverlayCounter();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.overlayCounter = overlayCounter);
export default overlayCounter;
