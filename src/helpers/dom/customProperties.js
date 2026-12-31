import { MOUNT_CLASS_TO } from '@config/debug';
import {hostEvents, HOST_EVENTS} from '@/host';
import mediaSizes from '@helpers/mediaSizes';
export class CustomProperties {
    constructor() {
        this.resetCache = () => {
            this.computedStyle = undefined;
            const cache = this.cache;
            this.cache = {};
            for (const i in cache) {
                this.getProperty(i);
            }
        };
        this.cache = {};
        this.nightElement = document.createElement('div');
        this.nightElement.className = 'night';
        this.nightElement.style.display = 'none';
        document.body.append(this.nightElement);
        hostEvents.on(HOST_EVENTS.THEME_CHANGED, this.resetCache);
        mediaSizes.addEventListener('resize', this.resetCache);
    }
    getProperty(name, night) {
        var _a, _b;
        const values = this.cache[name];
        const index = night ? 1 : 0;
        if (values === null || values === void 0 ? void 0 : values[index]) {
            return values[index];
        }
        (_a = this.computedStyle) !== null && _a !== void 0 ? _a : (this.computedStyle = window.getComputedStyle(document.documentElement));
        (_b = this.nightComputedStyle) !== null && _b !== void 0 ? _b : (this.nightComputedStyle = window.getComputedStyle(this.nightElement));
        const value = (night ? this.nightComputedStyle : this.computedStyle).getPropertyValue('--' + name).trim();
        return this.setPropertyCache(name, value, night);
    }
    getPropertyAsColor(name) {
        if (name[0] === '#') {
            return name;
        }
        const value = this.getProperty(name);
        if (value[0] === '#') {
            return value;
        }
        return `rgb(${value})`;
    }
    getPropertyAsSize(name) {
        const value = this.getProperty(name);
        let size;
        if (value[value.length - 1] === '%') {
        }
        else if (value.indexOf('rem')) {
            size = +value.replace('rem', '') * 16;
        }
        else {
            size = +value.replace('px', '');
        }
        return size;
    }
    setPropertyCache(name, value, night) {
        var _a;
        var _b;
        return ((_a = (_b = this.cache)[name]) !== null && _a !== void 0 ? _a : (_b[name] = []))[night ? 1 : 0] = value;
    }
}
const customProperties = new CustomProperties();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.customProperties = customProperties);
export default customProperties;
