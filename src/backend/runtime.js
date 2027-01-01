import {BACKEND_CONTRACT, BACKEND_DOMAINS} from './contract/index';
import {resolveProviderModel} from './model/checked.js';
import {MODEL_CONTRACT} from './model/contract.js';
import {FEATURE_MODEL} from './model/featureContracts.js';
import {readAccountRef} from './accountRef';
import {
  getActiveProvider,
  getProvider,
  getProviderFeatureSet
} from './registry';

const providerViews = new WeakMap();
const DEFAULT_ACCOUNT = Symbol('default');
const ALL_ACCOUNTS = Symbol('all');

const EMPTY_LIST = Object.freeze([]);
const LOCKED_STORY = Object.freeze({cantPin: true, cantDelete: true});

const FACT_ANSWERS = Object.freeze({
  false: () => false,
  undefined: () => undefined,
  emptyList: () => EMPTY_LIST,
  lockedStory: () => LOCKED_STORY
});

function unsupported(providerId, feature, called) {
  return () => {
    throw new Error(`Backend provider "${providerId}" does not support feature "${feature}" (called ${called})`);
  };
}

/** The provider's model, answering for the features it does not declare: facts as declared, builders by throwing. */
export function buildModel(providerId, model, featureSet) {
  const undeclared = Object.entries(FEATURE_MODEL).filter(([feature]) => !featureSet.has(feature));
  if(!undeclared.length) return model;
  const domains = Object.fromEntries(Object.keys(MODEL_CONTRACT).map((domain) => [domain, {...model[domain]}]));
  for(const [feature, functions] of undeclared) {
    for(const [domain, {build = [], ...facts}] of Object.entries(functions)) {
      for(const [answer, names] of Object.entries(facts)) {
        for(const name of names) domains[domain][name] = FACT_ANSWERS[answer];
      }
      for(const name of build) domains[domain][name] = unsupported(providerId, feature, `model.${domain}.${name}`);
    }
  }
  return Object.freeze(Object.fromEntries(
    Object.entries(domains).map(([domain, functions]) => [domain, Object.freeze(functions)])
  ));
}

function buildDomainService(providerId, domain, contract, featureSet, rawService) {
  const service = {};
  for(const method of contract.methodNames) {
    const feature = contract.methods[method].feature;
    service[method] = feature === 'core' || featureSet.has(feature) ?
      rawService[method] :
      unsupported(providerId, feature, `${domain}.${method}`);
  }
  return service;
}

function buildProviderView(provider, {accountNumber, all}) {
  const featureSet = getProviderFeatureSet(provider);
  const context = Object.freeze({accountNumber, all});
  const events = typeof provider.createEvents === 'function'
    ? provider.createEvents(context)
    : provider.events;

  const view = {
    providerId: provider.id,
    model: buildModel(provider.id, import.meta.env.PROD ? provider.model : resolveProviderModel(provider), featureSet),
    constants: provider.constants,
    events: Object.freeze({on: events.on.bind(events)}),
    supports(feature) {
      return featureSet.has(feature);
    }
  };

  for(const domain of BACKEND_DOMAINS) {
    const contract = BACKEND_CONTRACT[domain];
    const hasAny = contract.features.some((f) => f === 'core' || featureSet.has(f));
    let cachedService = null;
    Object.defineProperty(view, domain, {
      enumerable: true,
      get() {
        if(!cachedService) {
          const raw = hasAny ? provider.createService(domain, context) : null;
          cachedService = buildDomainService(provider.id, domain, contract, featureSet, raw);
        }
        return cachedService;
      }
    });
  }

  return view;
}

function getProviderView(provider, {accountNumber, all = false}) {
  let byKey = providerViews.get(provider);
  if(!byKey) {
    byKey = new Map();
    providerViews.set(provider, byKey);
  }
  const key = all ? ALL_ACCOUNTS : accountNumber === undefined ? DEFAULT_ACCOUNT : accountNumber;
  let view = byKey.get(key);
  if(!view) {
    view = buildProviderView(provider, {accountNumber, all});
    byKey.set(key, view);
  }
  return view;
}

function getActiveView() {
  return getProviderView(getActiveProvider(), {});
}

function forRef(ref) {
  const {providerId, accountId, all} = readAccountRef(ref);
  const provider = getProvider(providerId);
  if(!provider) {
    throw new Error(`Backend provider "${providerId}" is not registered`);
  }
  return getProviderView(provider, {accountNumber: accountId, all});
}

function forAccount(accountNumber) {
  return getProviderView(getActiveProvider(), {accountNumber, all: accountNumber === undefined});
}

export const backend = {
  for: forRef,
  forAccount,
  supports(feature) {
    return getActiveView().supports(feature);
  },
  get providerId() {
    return getActiveView().providerId;
  },
  get model() {
    return getActiveView().model;
  },
  get events() {
    return getActiveView().events;
  },
  get constants() {
    return getActiveView().constants;
  },
  get all() {
    return forAccount(undefined);
  }
};

for(const domain of BACKEND_DOMAINS) {
  Object.defineProperty(backend, domain, {
    enumerable: true,
    get() {
      return getActiveView()[domain];
    }
  });
}

export default backend;
