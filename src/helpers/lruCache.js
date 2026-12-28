export default class LruCache {
  constructor(options = {}) {
    const maxSize = typeof options === 'number' ? options : options.maxSize;
    this.maxSize = maxSize === undefined ? Infinity : Math.max(0, maxSize);
    this.isPinned = typeof options === 'object' ? options.isPinned : undefined;
    this.onEvict = typeof options === 'object' ? options.onEvict : undefined;
    this.map = new Map();
  }

  get size() {
    return this.map.size;
  }

  has(key) {
    return this.map.has(key);
  }

  peek(key) {
    return this.map.get(key);
  }

  get(key) {
    if(!this.map.has(key)) {
      return undefined;
    }
    const value = this.map.get(key);
    this.map.delete(key);
    this.map.set(key, value);
    return value;
  }

  touch(key) {
    return this.get(key);
  }

  set(key, value) {
    if(this.map.has(key)) {
      this.map.delete(key);
    }
    this.map.set(key, value);
    this.evict(this.maxSize > 0 ? key : undefined);
    return this;
  }

  delete(key) {
    return this.map.delete(key);
  }

  setMaxSize(maxSize) {
    this.maxSize = maxSize === undefined ? Infinity : Math.max(0, maxSize);
    return this.evict();
  }

  evict(protectedKey) {
    if(this.map.size <= this.maxSize) {
      return [];
    }
    const evicted = [];
    for(const [key, value] of this.map) {
      if(this.map.size <= this.maxSize) {
        break;
      }
      if((protectedKey !== undefined && key === protectedKey) || this.isPinned?.(key, value)) {
        continue;
      }
      this.map.delete(key);
      evicted.push(key);
      this.onEvict?.(key, value);
    }
    return evicted;
  }

  clear() {
    this.map.clear();
  }

  keys() {
    return this.map.keys();
  }

  values() {
    return this.map.values();
  }

  entries() {
    return this.map.entries();
  }

  [Symbol.iterator]() {
    return this.map[Symbol.iterator]();
  }
}
