export const METHOD_KINDS = Object.freeze(['query', 'command', 'peek', 'subscribe']);

function declareMethod(kind, spec = {}) {
  const feature = spec.feature || 'core';
  return Object.freeze({
    kind,
    feature,
    ...(spec.params !== undefined ? {params: Object.freeze(spec.params)} : {}),
    ...(spec.returns !== undefined ? {returns: spec.returns} : {}),
    ...(spec.description !== undefined ? {description: spec.description} : {})
  });
}

export function query(spec = {}) {
  return declareMethod('query', spec);
}

export function command(spec = {}) {
  return declareMethod('command', spec);
}

export function peek(spec = {}) {
  return declareMethod('peek', spec);
}

export function subscribe(spec = {}) {
  return declareMethod('subscribe', spec);
}

export function defineDomainContract({domain, methods, optionalFeatures = []}) {
  const frozenMethods = Object.freeze({...methods});
  const methodNames = Object.freeze(Object.keys(frozenMethods));
  const features = Object.freeze([...new Set([...methodNames.map((name) => frozenMethods[name].feature), ...optionalFeatures])]);
  return Object.freeze({
    domain,
    methods: frozenMethods,
    methodNames,
    features
  });
}
