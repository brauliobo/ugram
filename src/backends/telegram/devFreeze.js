const frozenCache = new WeakSet();

function isPlainObject(value) {
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function freezeForDev(value) {
  if(!value || typeof value !== 'object') {
    return value;
  }
  if(frozenCache.has(value)) {
    return value;
  }
  if(Array.isArray(value)) {
    frozenCache.add(value);
    for(let i = 0; i < value.length; ++i) {
      freezeForDev(value[i]);
    }
    return Object.freeze(value);
  }
  if(value instanceof Map || value instanceof Set) {
    frozenCache.add(value);
    for(const item of value.values()) {
      freezeForDev(item);
    }
    return value;
  }
  if(!isPlainObject(value) || typeof value.then === 'function') {
    return value;
  }
  frozenCache.add(value);
  const keys = Object.keys(value);
  for(let i = 0; i < keys.length; ++i) {
    freezeForDev(value[keys[i]]);
  }
  return Object.freeze(value);
}

export function freezeInvokeResultForDev(result, ack) {
  if(!result || typeof result !== 'object') {
    return result;
  }
  if(typeof result.then === 'function') {
    return result.then(freezeForDev);
  }
  if(ack && 'result' in result) {
    const inner = result.result;
    if(inner && typeof inner.then === 'function') {
      return Object.assign({}, result, {result: inner.then(freezeForDev)});
    }
    return Object.assign({}, result, {result: freezeForDev(inner)});
  }
  return freezeForDev(result);
}
