export default class VisibilityIntersector {
    constructor(onVisibilityChange, options) {
        this.items = new Map();
        this.locked = false;
        this.observer = new IntersectionObserver((entries) => {
            if (this.locked) {
                return;
            }
            const changed = [];
            entries.forEach((entry, index) => {
                const target = entry.target;
                if (this.items.get(target) === entry.isIntersecting) {
                    return;
                }
                else {
                    this.items.set(target, entry.isIntersecting);
                }
                /* if(entry.isIntersecting) {
                  console.log('ooo', entry);
                } */
                /* if(this.locked) {
                  return;
                } */
                const change = { target, visible: entry.isIntersecting, entry, index };
                // ! order will be incorrect so can't use it
                // changed[entry.isIntersecting ? 'unshift' : 'push'](change);
                changed.push(change);
                // onVisibilityChange(target, entry.isIntersecting);
            });
            changed.forEach((item) => {
                onVisibilityChange(item);
            });
        }, options);
    }
    getVisible() {
        const items = [];
        this.items.forEach((value, key) => {
            if (value) {
                items.push(key);
            }
        });
        return items;
    }
    clearVisible() {
        const visible = this.getVisible();
        for (const target of visible) {
            this.items.set(target, false);
        }
    }
    isVisible(target) {
        return !!this.items.get(target);
    }
    disconnect() {
        this.observer.disconnect();
        this.items.clear();
    }
    refresh() {
        this.observer.disconnect();
        // window.requestAnimationFrame(() => {
        const targets = [...this.items.keys()];
        for (const target of targets) {
            // this.items.set(target, false);
            this.observer.observe(target);
        }
        // });
    }
    refreshVisible() {
        const visible = this.getVisible();
        for (const target of visible) {
            this.observer.unobserve(target);
        }
        for (const target of visible) {
            this.observer.observe(target);
        }
    }
    observe(target) {
        this.items.set(target, false);
        this.observer.observe(target);
    }
    unobserve(target) {
        this.observer.unobserve(target);
        this.items.delete(target);
    }
    unlock() {
        this.locked = false;
    }
    unlockAndRefresh() {
        this.unlock();
        this.refresh();
    }
    lock() {
        this.locked = true;
    }
}
