import {CORE_MODEL} from './coreContract.js';
import {FEATURE_MODEL} from './featureContracts.js';

export const MODEL_FEATURES = Object.freeze({core: CORE_MODEL, ...FEATURE_MODEL});

function byDomain() {
  const domains = {};
  for(const functions of Object.values(MODEL_FEATURES)) {
    for(const [domain, names] of Object.entries(functions)) (domains[domain] ||= []).push(...names);
  }
  return Object.freeze(Object.fromEntries(Object.entries(domains).map(([domain, names]) => [domain, Object.freeze(names)])));
}

export const MODEL_CONTRACT = byDomain();

export function validateModel(model, featureSet) {
  if(!model || typeof model !== 'object') {
    throw new Error('Backend model must be a non-null object');
  }
  const missing = [];
  for(const [feature, functions] of Object.entries(MODEL_FEATURES)) {
    if(featureSet && feature !== 'core' && !featureSet.has(feature)) {
      continue;
    }
    for(const [domain, names] of Object.entries(functions)) {
      const impl = model[domain];
      if(!impl || typeof impl !== 'object') {
        missing.push(`${domain} (missing domain for feature "${feature}")`);
        continue;
      }
      for(const name of names) {
        if(typeof impl[name] !== 'function') {
          missing.push(`${domain}.${name}`);
        }
      }
    }
  }
  if(missing.length) {
    throw new Error(`Invalid backend model; missing functions:\n  - ${missing.join('\n  - ')}`);
  }
  return model;
}
