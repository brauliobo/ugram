const pathKey = path => (path instanceof Array ? path : [path]).join('.');

export function createMediaEditorPersistenceController(options = {}) {
  const cache = new Map();
  const invalid = new Set();
  const pending = new Set();
  const abortController = new AbortController();
  let disposed = false;

  const controller = {
    get(path, defaultValue, validate = () => true) {
      const key = pathKey(path);
      if(cache.has(key)) return cache.get(key);
      const value = options.read?.(path instanceof Array ? [...path] : path);
      if(value === undefined) {
        cache.set(key, structuredClone(defaultValue));
        return cache.get(key);
      }
      if(!validate(value)) {
        invalid.add(key);
        options.invalidate?.(path instanceof Array ? [...path] : path);
        cache.set(key, structuredClone(defaultValue));
        return cache.get(key);
      }
      cache.set(key, structuredClone(value));
      return cache.get(key);
    },
    set(path, value) {
      if(disposed) return false;
      const key = pathKey(path);
      cache.set(key, structuredClone(value));
      invalid.delete(key);
      if(options.write) {
        const task = Promise.resolve(options.write(
          path instanceof Array ? [...path] : path,
          structuredClone(value),
          {signal: abortController.signal}
        ));
        pending.add(task);
        task.catch(error => {
          if(!abortController.signal.aborted) options.onError?.(error);
        }).finally(() => pending.delete(task));
      }
      return true;
    },
    isInvalid(path) {
      return invalid.has(pathKey(path));
    },
    async flush() {
      await Promise.allSettled([...pending]);
    },
    dispose() {
      if(disposed) return;
      disposed = true;
      abortController.abort();
      cache.clear();
      invalid.clear();
    }
  };

  return controller;
}
