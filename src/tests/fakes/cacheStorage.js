const urlOf = (request) => new URL(typeof(request) === 'string' ? request : request.url, location.href).href;

/** In-memory `CacheStorage`: what the app stores is what it reads back, also after a reload. */
class Cache {
  entries = new Map();

  async match(request) {
    return this.entries.get(urlOf(request))?.clone();
  }

  async matchAll(request) {
    const found = request ? [await this.match(request)] : [...this.entries.values()].map((response) => response.clone());
    return found.filter(Boolean);
  }

  async put(request, response) {
    this.entries.set(urlOf(request), response);
  }

  async delete(request) {
    return this.entries.delete(urlOf(request));
  }

  async keys() {
    return [...this.entries.keys()].map((url) => new Request(url));
  }
}

export class CacheStorage {
  caches = new Map();

  async open(name) {
    let cache = this.caches.get(name);
    cache || this.caches.set(name, cache = new Cache());
    return cache;
  }

  async has(name) {
    return this.caches.has(name);
  }

  async delete(name) {
    return this.caches.delete(name);
  }

  async keys() {
    return [...this.caches.keys()];
  }

  async match(request) {
    for(const cache of this.caches.values()) {
      const response = await cache.match(request);
      if(response) return response;
    }
  }
}
