/**
 * `IntersectionObserver` for a page without layout: whatever is in the document is in view.
 * As in a browser, the first report comes after `observe` and later ones only on a change.
 */
export class IntersectionObserver {
  static closed = false;

  /** A closed page reports nothing more. */
  static closePage() {
    this.closed = true;
  }

  targets = new Map();

  constructor(callback) {
    this.callback = callback;
    this.mutations = new MutationObserver(() => this.deliver());
  }

  observe(target) {
    if(!this.targets.has(target)) {
      this.targets.set(target, undefined);
      this.mutations.observe(document, {subtree: true, childList: true});
      queueMicrotask(() => this.deliver());
    }
  }

  unobserve(target) {
    this.targets.delete(target);
  }

  disconnect() {
    this.targets.clear();
    this.mutations.disconnect();
  }

  deliver() {
    if(IntersectionObserver.closed) {
      return;
    }

    const entries = [];
    for(const [target, before] of this.targets) {
      const isIntersecting = target.isConnected;
      if(isIntersecting !== before) {
        this.targets.set(target, isIntersecting);
        const rect = target.getBoundingClientRect();
        entries.push({target, isIntersecting, intersectionRatio: +isIntersecting, boundingClientRect: rect, intersectionRect: rect, rootBounds: rect, time: performance.now()});
      }
    }

    entries.length && this.callback(entries, this);
  }
}
