import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import {subscribeTargetEvent} from '@/host/runtime';

let telegramInvoker = null;
let telegramProxy = null;
let telegramRootScope = null;

const pendingMirrorSubscriptions = new Set();
const pendingRootScopeListeners = new Set();

function flushPendingProxySubscriptions(proxy) {
  const subscribeMirror = proxy.mirrorHub
    ? (name, listener) => proxy.mirrorHub.subscribe(name, listener)
    : (typeof proxy.subscribeMirror === 'function' ? (name, listener) => proxy.subscribeMirror(name, listener) : null);
  if(subscribeMirror) {
    for(const entry of pendingMirrorSubscriptions) {
      entry.unsub = subscribeMirror(entry.name, entry.listener);
    }
    pendingMirrorSubscriptions.clear();
  }
}

function flushPendingRootScopeListeners(scope) {
  for(const entry of pendingRootScopeListeners) {
    scope.addEventListener(entry.name, entry.listener, entry.options);
    entry.attachedScope = scope;
  }
  pendingRootScopeListeners.clear();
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
    flushPendingProxySubscriptions(proxy);
  }
}

export function getTelegramProxy() {
  return telegramProxy;
}

export function requireTelegramProxy(operation) {
  if(!telegramProxy) {
    throw new Error(`Telegram proxy is not registered (called ${operation})`);
  }
  return telegramProxy;
}

export function setTelegramRootScope(scope) {
  telegramRootScope = scope;
  if(scope) {
    flushPendingRootScopeListeners(scope);
  }
}

export function getTelegramRootScope() {
  return telegramRootScope;
}

export function requireTelegramRootScope(operation) {
  if(!telegramRootScope) {
    throw new Error(`Telegram rootScope is not registered (called ${operation})`);
  }
  return telegramRootScope;
}

export function subscribeTelegramMirror(name, listener) {
  if(telegramProxy?.mirrorHub) {
    return telegramProxy.mirrorHub.subscribe(name, listener);
  }
  if(typeof telegramProxy?.subscribeMirror === 'function') {
    return telegramProxy.subscribeMirror(name, listener);
  }
  const entry = {name, listener, unsub: null};
  pendingMirrorSubscriptions.add(entry);
  let active = true;
  return () => {
    if(!active) {
      return;
    }
    active = false;
    pendingMirrorSubscriptions.delete(entry);
    entry.unsub?.();
    entry.unsub = null;
  };
}

export function subscribeTelegramProxyEvent(name, listener) {
  return subscribeTargetEvent(requireTelegramProxy(`proxyEvent.${name}`), name, listener);
}

export function subscribeTelegramServicePortEvent(name, listener) {
  return subscribeTargetEvent(requireTelegramProxy(`servicePort.${name}`).serviceMessagePort, name, listener);
}

export function addTelegramRootScopeListener(name, listener, options) {
  if(telegramRootScope) {
    telegramRootScope.addEventListener(name, listener, options);
    return;
  }
  pendingRootScopeListeners.add({name, listener, options, attachedScope: null});
}

export function removeTelegramRootScopeListener(name, listener, options) {
  if(telegramRootScope) {
    telegramRootScope.removeEventListener(name, listener, options);
  }
  for(const entry of pendingRootScopeListeners) {
    if(entry.name === name && entry.listener === listener) {
      pendingRootScopeListeners.delete(entry);
      entry.attachedScope?.removeEventListener(name, listener, options);
    }
  }
}

export function invokeTelegramManager(managerName, methodName, args, context) {
  if(!telegramInvoker) {
    throw new Error(`Telegram transport invoker is not registered (called ${managerName}.${methodName})`);
  }
  const accountNumber = context.all ? undefined : (context.accountNumber ?? getCurrentAccount());
  const ack = Boolean(context.ack);
  return telegramInvoker({
    name: managerName,
    method: methodName,
    args,
    accountNumber
  }, ack);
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
