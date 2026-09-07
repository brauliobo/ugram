function isThenable(value) {
  return !!value && typeof value.then === 'function';
}

export default function cacheThenRevalidate({cached, fetch, fresh, apply}) {
  const hasCache = cached !== undefined && cached !== null && !isThenable(cached);
  if(hasCache) {
    if(fresh !== false) {
      const next = fetch();
      if(isThenable(next)) next.then(apply, () => {});
      else if(apply) apply(next);
    }
    return cached;
  }
  return fetch();
}
