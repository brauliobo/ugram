import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';

let telegramInvoker = null;

export function setTelegramInvoker(fn) {
  telegramInvoker = fn;
}

export function getTelegramInvoker() {
  return telegramInvoker;
}

export function invokeTelegramManager(managerName, methodName, args, context) {
  const accountNumber = context.all ? undefined : (context.accountNumber ?? getCurrentAccount());
  const ack = Boolean(context.ack);
  const payload = {
    name: managerName,
    method: methodName,
    args,
    accountNumber
  };
  if(telegramInvoker) {
    return telegramInvoker(payload, ack);
  }
  return import('@lib/apiManagerProxy').then(({default: apiManagerProxy}) => {
    return apiManagerProxy.invoke('manager', payload, ack);
  });
}

export function createManagerService(bindings, context) {
  const service = {};
  for(const [contractMethod, [managerName, managerMethod]] of Object.entries(bindings)) {
    service[contractMethod] = (...args) => invokeTelegramManager(managerName, managerMethod, args, context);
  }
  return service;
}
