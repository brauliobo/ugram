import App from '@config/app';
import Modes from '@config/modes';
import {ONE_DAY} from '@helpers/date';
import {nextRandomUint} from '@helpers/random';
import {parseUriParamsLine} from '@helpers/string/parseUriParams';
import AccountController from '@lib/accounts/accountController';
import {changeAccount} from '@lib/accounts/changeAccount';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import {MAX_ACCOUNTS_FREE, MAX_ACCOUNTS_PREMIUM} from '@lib/accounts/constants';
import sessionStorage from '@lib/sessionStorage';
import {getNavigationPort} from '@lib/uiHostPort';
import telegramMeWebManager from '@lib/telegramMeWebManager';
import webPushApiManager from '@lib/webPushApiManager';
import backend, {BACKEND_EVENTS} from '@backend';
import {AuthStateKind} from '@backend/model';
import host from '@/host';

// * Randomly choose a version if user came from a search engine
function randomlyChooseVersionFromSearch() {
  try {
    if(App.isMainDomain &&
      document.referrer &&
      /(^|\.)(google|bing|duckduckgo|ya|yandex)\./i.test(new URL(document.referrer).host)) {
      const version = localStorage.getItem('kz_version');
      if(version === 'Z' || nextRandomUint(8) > 127) {
        localStorage.setItem('kz_version', 'Z');
        getNavigationPort().navigateToUrl('https://web.telegram.org/a/');
      }
      else {
        localStorage.setItem('kz_version', 'K');
      }
    }
  }
  catch {}
}
async function checkLastActiveAccountFromTMe() {
  try {
    if(App.isMainDomain &&
      document.referrer &&
      /^(t|telegram)\.me/i.test(new URL(document.referrer).host)) {
      const [totalAccounts, {accountNumber}] = await Promise.all([
        AccountController.getUnencryptedTotalAccounts(),
        sessionStorage.get('xt_instance')
      ]);
      if(accountNumber <= totalAccounts && accountNumber !== getCurrentAccount()) {
        changeAccount(accountNumber, false, true);
      }
    }
  }
  catch {}
}

export function prepare() {
  randomlyChooseVersionFromSearch();
  return checkLastActiveAccountFromTMe();
}

export function signedInHint() {
  try {
    return !!(localStorage.getItem('account1') || localStorage.getItem('user_auth'));
  } catch {
    return false;
  }
}

export function resolveAuth(authState) {
  const hash = location.hash;
  const splitted = hash.split('?');
  const params = parseUriParamsLine(splitted[1] ?? splitted[0].slice(1));
  if(params.tgWebAuthToken && backend.model.auth.stateKind(authState) !== AuthStateKind.SIGNED_IN) {
    const data = {
      token: params.tgWebAuthToken,
      dcId: +params.tgWebAuthDcId,
      userId: params.tgWebAuthUserId.toUserId(),
      isTest: params.tgWebAuthTest !== undefined && !!+params.tgWebAuthTest,
      tgAddr: params.tgaddr
    };
    if(data.isTest !== Modes.test) {
      const url = new URL(location.href);
      if(+params.tgWebAuthTest) {
        url.searchParams.set('test', '1');
      }
      else {
        url.searchParams.delete('test');
      }
      getNavigationPort().navigateToUrl(url.toString());
      return;
    }
    host.state.push('authState', authState = backend.model.auth.createState(AuthStateKind.SIGN_IMPORT, {data}));
  }
  if(params.tgWebAuthToken) {
    getNavigationPort().overrideHash(params.tgaddr ? '#?tgaddr=' + encodeURIComponent(params.tgaddr) : '');
  }
  return authState;
}

async function checkAccountLimit() {
  const totalAccounts = await AccountController.getTotalAccounts();
  const hasPremium = await backend.session.hasAnyAccountPremium();
  const limit = hasPremium ? MAX_ACCOUNTS_PREMIUM : MAX_ACCOUNTS_FREE;
  if(getCurrentAccount() > Math.min(limit, totalAccounts + 1)) changeAccount(1);
}

function syncAuthorized() {
  const sync = () => telegramMeWebManager.setAuthorized(true);
  setInterval(sync, ONE_DAY);
  sync();
}

export function onAuth(signedIn) {
  if(signedIn) return syncAuthorized();
  const unsubscribe = backend.events.on(BACKEND_EVENTS.USER_AUTH, () => {
    unsubscribe();
    syncAuthorized();
  });
  void checkAccountLimit();
  telegramMeWebManager.setAuthorized(false);
  webPushApiManager.unsubscribe();
}
