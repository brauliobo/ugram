import {CORE_MODEL} from './coreContract.js';
import {FEATURE_MODEL} from './featureContracts.js';

const functionNames = (domains) => Object.freeze(Object.fromEntries(
  Object.entries(domains).map(([domain, answers]) => [domain, Object.freeze(Object.values(answers).flat())])
));

export const MODEL_FEATURES = Object.freeze({
  core: CORE_MODEL,
  ...Object.fromEntries(Object.entries(FEATURE_MODEL).map(([feature, domains]) => [feature, functionNames(domains)]))
});

function byDomain() {
  const domains = {};
  for(const functions of Object.values(MODEL_FEATURES)) {
    for(const [domain, names] of Object.entries(functions)) (domains[domain] ||= []).push(...names);
  }
  return Object.freeze(Object.fromEntries(Object.entries(domains).map(([domain, names]) => [domain, Object.freeze(names)])));
}

export const MODEL_CONTRACT = byDomain();

/** A provider implements every function of the features it declares and none of the others. */
export function validateModel(model, featureSet) {
  if(!model || typeof model !== 'object') {
    throw new Error('Backend model must be a non-null object');
  }
  const missing = [];
  const undeclared = [];
  for(const [feature, functions] of Object.entries(MODEL_FEATURES)) {
    const declared = !featureSet || feature === 'core' || featureSet.has(feature);
    for(const [domain, names] of Object.entries(functions)) {
      const impl = model[domain];
      if(declared && (!impl || typeof impl !== 'object')) {
        missing.push(`${domain} (missing domain for feature "${feature}")`);
        continue;
      }
      for(const name of names) {
        const implemented = typeof impl?.[name] === 'function';
        if(declared && !implemented) missing.push(`${domain}.${name}`);
        if(!declared && implemented) undeclared.push(`${domain}.${name} (feature "${feature}")`);
      }
    }
  }
  if(missing.length) {
    throw new Error(`Invalid backend model; missing functions:\n  - ${missing.join('\n  - ')}`);
  }
  if(undeclared.length) {
    throw new Error(`Invalid backend model; functions of undeclared features:\n  - ${undeclared.join('\n  - ')}`);
  }
  return model;
}
