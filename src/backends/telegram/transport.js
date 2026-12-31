import apiManagerProxy from '@lib/apiManagerProxy';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';

export function invokeTelegramManager(managerName, methodName, args, context) {
  const accountNumber = context.all ? undefined : (context.accountNumber ?? getCurrentAccount());
  const ack = Boolean(context.ack);
  return apiManagerProxy.invoke('manager', {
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
