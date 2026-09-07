function isThenable(value) {
  return !!value && typeof value.then === 'function';
}

export default function fromLocalThenFetch(local, fetch) {
  if(local !== undefined) {
    const next = fetch?.();
    if(isThenable(next)) next.catch(() => {});
    return {cached: true, result: Promise.resolve(local)};
  }
  return {cached: false, result: Promise.resolve(fetch())};
}

export function readSwrThenFetch(store, args) {
  return fromLocalThenFetch(store.getCached(args), () => store.request(args));
}
