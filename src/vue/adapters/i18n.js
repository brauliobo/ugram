import I18n from '@lib/langPack';

const defaultI18nSource = I18n;

export function toPlainText(value) {
  if(value === undefined || value === null) return '';
  if(typeof value === 'string') return value;
  if(typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  if(typeof Node !== 'undefined' && value instanceof Node) {
    return value.textContent || '';
  }
  if(typeof value === 'object' && typeof value.textContent === 'string') {
    return value.textContent;
  }
  return String(value);
}

function sanitizeI18nArg(arg) {
  if(arg && typeof arg === 'object') {
    if((typeof Node !== 'undefined' && arg instanceof Node) || typeof arg.textContent === 'string') {
      return arg.textContent || '';
    }
  }
  return arg;
}

export function createI18nAdapter(source = defaultI18nSource) {
  return {
    t(key, args) {
      const normalizedArgs = Array.isArray(args) ? args.map(sanitizeI18nArg) : args;
      return source.format(key, true, normalizedArgs);
    },
    getSnapshot: source.getSnapshot,
    subscribe(listener, lifecycle) {
      if(lifecycle.disposed) {
        return () => {};
      }
      const unsubscribeSource = source.subscribe(listener);
      let subscribed = true;
      const unregisterLifecycle = lifecycle.onDispose(() => unsubscribe());
      function unsubscribe() {
        if(!subscribed) {
          return;
        }
        subscribed = false;
        unsubscribeSource();
        unregisterLifecycle();
      }
      return unsubscribe;
    }
  };
}
