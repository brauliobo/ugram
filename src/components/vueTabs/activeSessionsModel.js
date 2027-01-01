import backend from '@backend';
import {BackendErrorKind} from '@backend/model';

export function sessionErrorKey(error) {
  return backend.model.error.kind(error) === BackendErrorKind.SESSION_TOO_NEW ?
    'RecentSessions.Error.FreshReset' : 'Error.AnError';
}

export const ACTIVE_SESSION_ROW_KIND = Object.freeze({
  AUTHORIZATION: 'authorization',
  BUSINESS_BOT: 'business_bot',
  WEB: 'web'
});

function createAuthorizationRow(authorization) {
  const current = backend.model.auth.isCurrentAuthorization(authorization);
  const details = backend.model.auth.sessionDetails(authorization);
  return {
    authorization,
    current,
    dateTimestamp: current ? undefined : Math.max(details.activeAt, details.createdAt),
    details: [details.deviceModel, details.systemVersion || authorization.platform].filter(Boolean).join(', '),
    hash: String(authorization.hash),
    id: String(authorization.hash),
    interactive: !current,
    kind: ACTIVE_SESSION_ROW_KIND.AUTHORIZATION,
    subtitle: [authorization.ip, authorization.country].filter(Boolean).join(' - '),
    title: [details.appName, details.appVersion].join(' ')
  };
}

function createConnectedBotRow(connectedBot) {
  const peerId = backend.model.peer.connectedBot(connectedBot).peerId;
  const botId = peerId.toUserId();
  return {
    connectedBot,
    current: false,
    dateTimestamp: connectedBot.date,
    details: [connectedBot.device, connectedBot.location].filter(Boolean).join(', '),
    id: `business-bot-${String(botId)}`,
    interactive: true,
    kind: ACTIVE_SESSION_ROW_KIND.BUSINESS_BOT,
    peerId,
    subtitleLangKey: 'ChatAutomation.Session'
  };
}

export function createActiveSessionsSnapshot(authorizations, connectedBot) {
  const currentAuthorization = authorizations.find((authorization) => backend.model.auth.isCurrentAuthorization(authorization));
  const otherAuthorizations = authorizations.filter((authorization) => !backend.model.auth.isCurrentAuthorization(authorization));
  return {
    connectedBot,
    current: currentAuthorization && createAuthorizationRow(currentAuthorization),
    rows: [
      ...(connectedBot ? [createConnectedBotRow(connectedBot)] : []),
      ...otherAuthorizations.map(createAuthorizationRow)
    ]
  };
}

function createWebSessionRow(authorization) {
  const details = backend.model.auth.sessionDetails(authorization);
  return {
    authorization,
    dateTimestamp: Math.max(details.activeAt, details.createdAt),
    details: [authorization.domain, authorization.browser, authorization.platform].filter(Boolean).join(', '),
    disabled: false,
    hash: authorization.hash,
    id: String(authorization.hash),
    interactive: true,
    kind: ACTIVE_SESSION_ROW_KIND.WEB,
    peerId: details.botPeerId,
    subtitle: [authorization.ip, authorization.region].join(' - ')
  };
}

export function createWebSessionRows(authorizations) {
  return authorizations.map(createWebSessionRow);
}
