import isObjectLiteral from '@helpers/object/isObjectLiteral';

const hasOwn = Object.prototype.hasOwnProperty;

const isPlainObject = (value) => value !== null &&
  typeof value === 'object' &&
  !ArrayBuffer.isView(value) &&
  !(value instanceof ArrayBuffer) &&
  !(value instanceof Date);

function isEqualBytes(a, b) {
  if(a.length !== b.length) return false;
  for(let i = 0; i < a.length; i++) {
    if(a[i] !== b[i]) return false;
  }
  return true;
}

function isEqualTypedArray(a, b) {
  if(a.constructor !== b.constructor || a.byteLength !== b.byteLength) {
    return false;
  }
  if(a instanceof Uint8Array && b instanceof Uint8Array) {
    return isEqualBytes(a, b);
  }
  return isEqualBytes(
    new Uint8Array(a.buffer, a.byteOffset, a.byteLength),
    new Uint8Array(b.buffer, b.byteOffset, b.byteLength)
  );
}

function isValueEqual(a, b) {
  if(Object.is(a, b)) return true;
  if(a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if(ArrayBuffer.isView(a) && ArrayBuffer.isView(b)) return isEqualTypedArray(a, b);
  if(a instanceof ArrayBuffer && b instanceof ArrayBuffer) {
    return isEqualBytes(new Uint8Array(a), new Uint8Array(b));
  }
  if(a instanceof Date && b instanceof Date) return Object.is(a.getTime(), b.getTime());
  const isArrA = Array.isArray(a);
  if(isArrA !== Array.isArray(b)) return false;
  if(isArrA) {
    if(a.length !== b.length) return false;
    for(let i = 0; i < a.length; i++) {
      if(!isValueEqual(a[i], b[i])) return false;
    }
    return true;
  }
  if(!isPlainObject(a) || !isPlainObject(b)) return false;
  let countA = 0;
  for(const key in a) {
    if(!hasOwn.call(a, key) || a[key] === undefined) continue;
    countA++;
    if(!isValueEqual(a[key], b[key])) return false;
  }
  let countB = 0;
  for(const key in b) {
    if(!hasOwn.call(b, key) || b[key] === undefined) continue;
    countB++;
  }
  return countA === countB;
}

export function cloneValue(value) {
  if(value === null || typeof value !== 'object') return value;
  if(Array.isArray(value)) {
    const length = value.length;
    const out = new Array(length);
    for(let i = 0; i < length; i++) {
      out[i] = cloneValue(value[i]);
    }
    return out;
  }
  if(ArrayBuffer.isView(value)) {
    if(value instanceof DataView) {
      return new DataView(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
    }
    return new value.constructor(value);
  }
  if(value instanceof ArrayBuffer) return value.slice(0);
  if(value instanceof Date) return new Date(value.getTime());
  const out = {};
  for(const key in value) {
    if(hasOwn.call(value, key)) {
      out[key] = cloneValue(value[key]);
    }
  }
  return out;
}

export function reconcileValueWithStatus(current, next) {
  if(Object.is(current, next)) {
    return {changed: false, value: current};
  }
  if(ArrayBuffer.isView(current) && ArrayBuffer.isView(next)) {
    if(isEqualTypedArray(current, next)) {
      return {changed: false, value: current};
    }
    return {changed: true, value: cloneValue(next)};
  }
  if(current instanceof ArrayBuffer && next instanceof ArrayBuffer) {
    if(isEqualBytes(new Uint8Array(current), new Uint8Array(next))) {
      return {changed: false, value: current};
    }
    return {changed: true, value: next.slice(0)};
  }
  if(current instanceof Date && next instanceof Date) {
    if(Object.is(current.getTime(), next.getTime())) {
      return {changed: false, value: current};
    }
    return {changed: true, value: new Date(next.getTime())};
  }
  if(!isPlainObject(current) || !isPlainObject(next) || Array.isArray(current) !== Array.isArray(next)) {
    return {changed: true, value: cloneValue(next)};
  }

  if(Array.isArray(current)) {
    const prevLength = current.length;
    const nextLength = next.length;
    let changed = prevLength !== nextLength;
    for(let index = 0; index < nextLength; index++) {
      const item = next[index];
      if(index < prevLength && isValueEqual(current[index], item)) {
        continue;
      }
      current[index] = cloneValue(item);
      changed = true;
    }
    if(prevLength > nextLength) {
      current.length = nextLength;
    }
    return {changed, value: current};
  }

  let changed = false;
  for(const key in current) {
    if(!hasOwn.call(current, key)) continue;
    if(!(key in next) || next[key] === undefined) {
      if(current[key] !== undefined) {
        changed = true;
      }
      delete current[key];
    }
  }
  for(const key in next) {
    if(!hasOwn.call(next, key)) continue;
    const nextVal = next[key];
    if(nextVal === undefined) {
      if(key in current) {
        if(current[key] !== undefined) {
          changed = true;
        }
        delete current[key];
      }
      continue;
    }
    if(!(key in current)) {
      current[key] = cloneValue(nextVal);
      changed = true;
      continue;
    }
    const reconciled = reconcileValueWithStatus(current[key], nextVal);
    if(reconciled.changed) {
      current[key] = reconciled.value;
      changed = true;
    }
  }
  return {changed, value: current};
}

export default function reconcileValue(current, next) {
  return reconcileValueWithStatus(current, next).value;
}

/** Updates `current` in place. An object it starts from is a copy: `next` stays the caller's. */
export function assignObject(current, next) {
  if(Object.is(current, next)) return current;
  if(!isPlainObject(current) || !isPlainObject(next) || Array.isArray(current) || Array.isArray(next)) {
    return isObjectLiteral(next) ? {...next} : next;
  }
  for(const key in current) {
    if(hasOwn.call(current, key) && !(key in next)) {
      delete current[key];
    }
  }
  Object.assign(current, next);
  return current;
}
