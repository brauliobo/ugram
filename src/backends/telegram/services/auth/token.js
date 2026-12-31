import {AuthStepKind} from '@backend/contract/auth';
import {STATE_INIT} from '@config/state';
import {invokeTelegramManager} from '../../transport';

export async function startTokenImportStep(machine, context, tokenData = {}, transitions) {
  const data = {
    token: tokenData.token,
    userId: tokenData.userId,
    dcId: tokenData.dcId,
    isTest: tokenData.isTest,
    tgAddr: tokenData.tgAddr
  };

  void invokeTelegramManager('appStateManager', 'pushToState', ['authState', {
    _: 'authStateSignImport',
    data
  }], context).catch(() => {});

  machine.setStep({
    kind: AuthStepKind.TOKEN,
    status: 'importing',
    tgAddr: data.tgAddr || ''
  });

  try {
    const authorization = await invokeTelegramManager(
      'appAccountManager',
      'importWebTokenAuthorization',
      [{dcId: data.dcId, token: data.token}],
      context
    );
    if(authorization?._ === 'auth.authorization') {
      return machine.setAuthenticated(authorization.user?.id);
    }
    return STATE_INIT.authState?._ === 'authStateSignQr' ?
      transitions.startQr() :
      transitions.startIdentifier();
  } catch(error) {
    if(String(error?.type) === 'SESSION_PASSWORD_NEEDED') {
      return transitions.startPassword();
    }
    return STATE_INIT.authState?._ === 'authStateSignQr' ?
      transitions.startQr() :
      transitions.startIdentifier();
  }
}
