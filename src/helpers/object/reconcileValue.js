import deepEqual from '@helpers/object/deepEqual';

const isObject = (value) => value !== null && typeof value === 'object';

export function cloneValue(value) {
  if(Array.isArray(value)) return value.map(cloneValue);
  if(!isObject(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneValue(item)]));
}

export default function reconcileValue(current, next) {
  if(deepEqual(current, next)) return current;
  if(!isObject(current) || !isObject(next) || Array.isArray(current) !== Array.isArray(next)) {
    return cloneValue(next);
  }

  if(Array.isArray(current)) {
    return next.map((item, index) => (
      index < current.length && deepEqual(current[index], item) ? current[index] : cloneValue(item)
    ));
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
  if(!isObject(current) || !isObject(next) || Array.isArray(current) || Array.isArray(next)) {
    return next;
  }
  for(const key of Object.keys(current)) {
    if(!(key in next)) delete current[key];
  }
  Object.assign(current, next);
  return current;
}
