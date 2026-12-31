import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';

let telegramInvoker = null;

export function setTelegramInvoker(fn) {
  telegramInvoker = fn;
}

export function getTelegramInvoker() {
  return telegramInvoker;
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
  for(const [contractMethod, [managerName, managerMethod]] of Object.entries(bindings)) {
    service[contractMethod] = (...args) => invokeTelegramManager(managerName, managerMethod, args, context);
  }
  return service;
}
