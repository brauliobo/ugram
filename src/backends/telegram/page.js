import createHostOperations from './hostOperations';
import rootScope from '@lib/rootScope';
import {createTelegramProvider} from './index';
import createTelegramLocalCaches from './storage/localCaches';

export function createPageProvider() {
  return {...createTelegramProvider(), start};
}

async function start(host) {
  host.startRemote(createHostOperations(rootScope), rootScope);
  const [{prepare, signedInHint, resolveAuth, onAuth}, {default: proxy}] = await Promise.all([
    import('./pageAccount'),
    import('@lib/apiManagerProxy')
  ]);
  createTelegramLocalCaches();
  return {
    prepare,
    signedInHint,
    resolveAuth,
    onAuth,
    onEnvironmentChange: () => proxy.sendEnvironment(),
    onLanguageChange: (language) => proxy.onLanguageChange(language),
    async loadAccount() {
      const {accountNumber, stateResult} = await proxy.loadCurrentAccountState();
      return {
        authState: stateResult.state.authState,
        activate() {
          void proxy.sendAccountState(accountNumber, stateResult);
          void proxy.loadAllStates().then((states) => proxy.sendAllStates(states, accountNumber));
        }
      };
    }
  };
}
