import {MODEL_SIGNATURES} from './signatures.js';

const checkedModels = new WeakMap();

function describe(value) {
  if(value === null || typeof value !== 'object') return String(value);
  return value._ || value.entityType || `{${Object.keys(value).slice(0, 4).join(', ')}}`;
}

function parseParam(name, spec, entityTypes) {
  if(!spec) return;
  const checks = spec.replace('?', '').split('|').map((type) => {
    if(!entityTypes[type]) throw new Error(`${name}: the provider declares no entity type "${type}"`);
    return entityTypes[type];
  });
  return {spec, optional: spec.endsWith('?'), checks};
}

function checkFunction(name, fn, signature, entityTypes) {
  const params = signature.map((spec) => parseParam(name, spec, entityTypes));
  return (...args) => {
    params.forEach((param, i) => {
      const value = args[i];
      if(!param || (value === undefined || value === null ? param.optional : param.checks.some((is) => is(value)))) return;
      throw new TypeError(`${name}: argument ${i + 1} expects ${param.spec}, got ${describe(value)}`);
    });
    return fn(...args);
  };
}

function checkDomain(domain, functions, entityTypes) {
  const signatures = MODEL_SIGNATURES[domain];
  if(!signatures) return functions;
  return Object.freeze(Object.fromEntries(Object.entries(functions).map(([key, fn]) => {
    const signature = signatures[key];
    if(!signature?.some(Boolean)) return [key, fn];
    return [key, checkFunction(`backend.model.${domain}.${key}`, fn, signature, entityTypes)];
  })));
}

/** Development view of a provider model: every argument must be of the entity type its function declares. */
export function resolveProviderModel({model, entityTypes}) {
  if(!entityTypes) return model;
  let checked = checkedModels.get(model);
  if(!checked) {
    checked = Object.freeze(Object.fromEntries(Object.entries(model).map(
      ([domain, functions]) => [domain, checkDomain(domain, functions, entityTypes)]
    )));
    checkedModels.set(model, checked);
  }
  return checked;
}
