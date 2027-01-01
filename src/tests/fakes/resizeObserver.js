const observers = new WeakMap();

export class ResizeObserver {
  targets = new Set();

  constructor(callback) {
    this.callback = callback;
  }

  observe(target) {
    this.targets.add(target);
    if(!observers.has(target)) observers.set(target, new Set());
    observers.get(target).add(this);
  }

  unobserve(target) {
    this.targets.delete(target);
    observers.get(target)?.delete(this);
  }

  disconnect() {
    for(const target of this.targets) this.unobserve(target);
  }
}

export function resize(target, width, height) {
  const contentRect = new DOMRectReadOnly(0, 0, width, height);
  const size = [{inlineSize: width, blockSize: height}];
  const entry = {target, contentRect, contentBoxSize: size, borderBoxSize: size, devicePixelContentBoxSize: size};
  for(const observer of observers.get(target) || []) observer.callback([entry], observer);
}
