import {AuthMethod, AuthStepKind} from '@backend/contract/auth';
import AccountController from '@lib/accounts/accountController';
import bytesCmp from '@helpers/bytes/bytesCmp';
import bytesToBase64 from '@helpers/bytes/bytesToBase64';
import {invokeTelegramManager} from '../../transport';

const QR_FETCH_INTERVAL_SEC = 3;

function tokenToUri(token) {
  const encoded = bytesToBase64(token).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return 'tg://login?token=' + encoded;
}

export function startQrStep(machine, context, transitions) {
  void invokeTelegramManager('appStateManager', 'pushToState', ['authState', {_: 'authStateSignQr'}], context)
    .catch(() => {});

  const step = machine.setStep({
    kind: AuthStepKind.QR,
    uri: '',
    expiresAt: 0,
    availableMethods: [AuthMethod.PHONE, AuthMethod.PASSKEY]
  });

  let cancelled = false;
  let timerId;
  let previousToken;

  const scheduleNext = (delayMs) => {
    if(cancelled) return;
    timerId = setTimeout(() => {
      void tick();
    }, delayMs);
  };

  const tick = async() => {
    if(cancelled || !machine.isCurrentKind(AuthStepKind.QR)) return;
    try {
      const userIds = await AccountController.getUserIds();
      if(cancelled) return;
      let loginToken = await invokeTelegramManager(
        'appAccountManager',
        'exportLoginToken',
        [userIds.map((userId) => userId.toUserId())],
        context
      );
      if(cancelled) return;

      if(loginToken?._ === 'auth.loginTokenMigrateTo') {
        loginToken = await invokeTelegramManager(
          'appAccountManager',
          'importLoginToken',
          [loginToken.token, loginToken.dc_id],
          context
        );
        if(cancelled) return;
      }

      if(loginToken?._ === 'auth.loginTokenSuccess') {
        if(loginToken.authorization?._ === 'auth.authorization') {
          machine.setAuthenticated(loginToken.authorization.user?.id);
        }
        return;
      }

      if(loginToken?._ !== 'auth.loginToken') return;

      if(!previousToken || !bytesCmp(previousToken, loginToken.token)) {
        previousToken = loginToken.token;
        machine.setStep({
          ...machine.currentStep,
          uri: tokenToUri(loginToken.token),
          expiresAt: loginToken.expires || 0
        });
      }

      const nowSec = Date.now() / 1000;
      const offset = await invokeTelegramManager('timeManager', 'getServerTimeOffset', [], context).catch(() => 0);
      if(cancelled) return;
      const diff = (loginToken.expires || 0) - nowSec - offset;
      const delayMs = diff > QR_FETCH_INTERVAL_SEC ?
        QR_FETCH_INTERVAL_SEC * 1000 :
        Math.max(0, diff * 1000) | 0;
      scheduleNext(delayMs);
    } catch(err) {
      if(cancelled) return;
      const type = String(err?.type);
      if(type === 'SESSION_PASSWORD_NEEDED') {
        void transitions.startPassword();
        return;
      }
      if(type === 'AUTH_TOKEN_EXPIRED') {
        scheduleNext(0);
      }
    }
  };

  machine.setPoller(() => {
    void tick();
    return () => {
      cancelled = true;
      if(timerId !== undefined) {
        clearTimeout(timerId);
        timerId = undefined;
      }
    };
  });

  return step;
}
