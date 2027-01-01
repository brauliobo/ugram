import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import {subscribeTargetEvent} from '@/host/runtime';

let telegramInvoker = null;
let telegramProxy = null;
let telegramRootScope = null;

const pendingMirrorSubscriptions = new Set();
const pendingRootScopeListeners = new Set();

function flushPendingSubscriptions() {
  for(const entry of pendingMirrorSubscriptions) {
    const proxy = getTelegramProxy(entry.context);
    if(!proxy) continue;
    entry.unsub = proxy.subscribeMirror(entry.name, entry.listener);
    pendingMirrorSubscriptions.delete(entry);
  }
  for(const entry of pendingRootScopeListeners) {
    const scope = getTelegramRootScope(entry.context);
    if(!scope) continue;
    scope.addEventListener(entry.name, entry.listener, entry.options);
    pendingRootScopeListeners.delete(entry);
  }
}

export function setTelegramInvoker(fn) {
  telegramInvoker = fn;
}

export function getTelegramInvoker() {
  return telegramInvoker;
}

export function setTelegramProxy(proxy) {
  telegramProxy = proxy;
  if(proxy) {
    flushPendingSubscriptions();
  }
}

export function getTelegramProxy(context) {
  return context?.accountNumber === undefined ? telegramProxy : telegramProxy?.forAccount(context.accountNumber);
}

export function requireTelegramProxy(operation, context) {
  if(!telegramProxy) {
    throw new Error(`Telegram proxy is not registered (called ${operation})`);
  }
  return getTelegramProxy(context);
}

export function setTelegramRootScope(scope) {
  telegramRootScope = scope;
  if(scope) {
    flushPendingSubscriptions();
  }
}

export function getTelegramRootScope(context) {
  return context?.accountNumber === undefined ? telegramRootScope : getTelegramProxy(context)?.scope;
}

export function requireTelegramRootScope(operation, context) {
  const scope = getTelegramRootScope(context);
  if(!scope) {
    throw new Error(`Telegram rootScope is not registered (called ${operation})`);
  }
  return scope;
}

export function subscribeTelegramMirror(name, listener, context) {
  const proxy = getTelegramProxy(context);
  if(proxy) return proxy.subscribeMirror(name, listener);
  const entry = {name, listener, context};
  pendingMirrorSubscriptions.add(entry);
  return () => {
    pendingMirrorSubscriptions.delete(entry);
    entry.unsub?.();
  };
}

export function subscribeTelegramServicePortEvent(name, listener) {
  const servicePort = requireTelegramProxy(`servicePort.${name}`).serviceMessagePort;
  return servicePort ? subscribeTargetEvent(servicePort, name, listener) : () => {};
}

export function addTelegramRootScopeListener(name, listener, options, context) {
  const scope = getTelegramRootScope(context);
  if(scope) {
    scope.addEventListener(name, listener, options);
  } else {
    pendingRootScopeListeners.add({name, listener, options, context});
  }
}

export function removeTelegramRootScopeListener(name, listener, options, context) {
  getTelegramRootScope(context)?.removeEventListener(name, listener, options);
  for(const entry of pendingRootScopeListeners) {
    if(entry.context === context && entry.name === name && entry.listener === listener) {
      pendingRootScopeListeners.delete(entry);
    }
  }
}

export function telegramAccountNumber(context) {
  return context.all ? undefined : (context.accountNumber ?? getCurrentAccount());
}

export function invokeTelegramManager(managerName, methodName, args, context) {
  if(!telegramInvoker) {
    throw new Error(`Telegram transport invoker is not registered (called ${managerName}.${methodName})`);
  }
  return telegramInvoker({
    name: managerName,
    method: methodName,
    args,
    accountNumber: telegramAccountNumber(context)
  });
}

export function createManagerService(bindings, context) {
  const service = {};
  for(const [contractMethod, [managerName, managerMethod, toManagerArgs, fromManagerResult]] of Object.entries(bindings)) {
    service[contractMethod] = (...args) => {
      const promise = invokeTelegramManager(
        managerName,
        managerMethod,
        toManagerArgs ? toManagerArgs(...args) : args,
        context
      );
      return fromManagerResult ? promise.then(fromManagerResult) : promise;
    };
  }
  return service;
}
