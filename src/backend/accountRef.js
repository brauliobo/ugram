const accountRefStore = new WeakMap();

export function createAccountRef({providerId, accountId, all = false}) {
  if(typeof providerId !== 'string' || !providerId.trim()) {
    throw new Error('accountRef requires a non-empty string providerId');
  }
  const ref = Object.freeze({__accountRef: true});
  accountRefStore.set(ref, Object.freeze({
    providerId,
    accountId,
    all: Boolean(all)
  }));
  return ref;
}

export function readAccountRef(ref) {
  const data = accountRefStore.get(ref);
  if(!data) {
    throw new Error('Invalid accountRef: create one via createAccountRef()');
  }
  return data;
}

export function isAccountRef(value) {
  return accountRefStore.has(value);
}
