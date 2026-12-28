import deepEqual from '@helpers/object/deepEqual';

const isPlainObject = (value) => value !== null &&
  typeof value === 'object' &&
  !ArrayBuffer.isView(value) &&
  !(value instanceof ArrayBuffer) &&
  !(value instanceof Date);

export function cloneValue(value) {
  if(Array.isArray(value)) return value.map(cloneValue);
  if(ArrayBuffer.isView(value)) return new value.constructor(value);
  if(value instanceof ArrayBuffer) return value.slice(0);
  if(value instanceof Date) return new Date(value.getTime());
  if(!isPlainObject(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneValue(item)]));
}

export default function reconcileValue(current, next) {
  if(deepEqual(current, next)) return current;
  if(!isPlainObject(current) || !isPlainObject(next) || Array.isArray(current) !== Array.isArray(next)) {
    return cloneValue(next);
  }

  if(Array.isArray(current)) {
    const nextLength = next.length;
    for(let index = 0; index < nextLength; index++) {
      const item = next[index];
      current[index] = index < current.length && deepEqual(current[index], item)
        ? current[index]
        : cloneValue(item);
    }
    current.length = nextLength;
    return current;
  }

  for(const key of Object.keys(current)) {
    if(!(key in next)) delete current[key];
  }
  for(const [key, value] of Object.entries(next)) {
    current[key] = reconcileValue(current[key], value);
  }
  return current;
}

export function assignObject(current, next) {
  if(deepEqual(current, next)) return current;
  if(!isPlainObject(current) || !isPlainObject(next) || Array.isArray(current) || Array.isArray(next)) {
    return next;
  }
  for(const key of Object.keys(current)) {
    if(!(key in next)) delete current[key];
  }
  Object.assign(current, next);
  return current;
}
