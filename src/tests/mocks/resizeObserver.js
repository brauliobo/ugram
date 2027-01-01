export const resizeObserverInstances = [];
export class ResizeObserverMock {
    constructor(cb) {
        this.observe = vi.fn();
        this.unobserve = vi.fn();
        this.disconnect = vi.fn();
        this.callback = cb;
        resizeObserverInstances.push(this);
    }
}
