import type {Authorization, ConnectedBot, WebAuthorization} from '@layer';
import type {LangPackKey} from '@lib/langPack';

export type ActiveSessionRow = {
  id: string,
  kind: 'authorization' | 'connectedBot',
  hash?: string,
  peerId?: PeerId,
  title?: string,
  subtitle?: string,
  subtitleLangKey?: LangPackKey,
  details: string,
  dateTimestamp?: number,
  current: boolean,
  interactive: boolean,
  authorization?: Authorization.authorization,
  connectedBot?: ConnectedBot.connectedBot
};

export type ActiveSessionsSnapshot = {
  current?: ActiveSessionRow,
  rows: ActiveSessionRow[],
  connectedBot?: ConnectedBot.connectedBot
};

export type ActiveWebSessionRow = {
  id: string,
  kind: 'web',
  hash: Long,
  peerId: PeerId,
  details: string,
  subtitle: string,
  dateTimestamp: number,
  interactive: true,
  disabled: boolean,
  authorization: WebAuthorization
};

export function createAuthorizationRow(authorization: Authorization.authorization): ActiveSessionRow {
  const current = !!authorization.pFlags.current;

  return {
    id: String(authorization.hash),
    kind: 'authorization',
    hash: String(authorization.hash),
    title: [authorization.app_name, authorization.app_version].join(' '),
    subtitle: [authorization.ip, authorization.country].filter(Boolean).join(' - '),
    details: [authorization.device_model, authorization.system_version || authorization.platform].filter(Boolean).join(', '),
    dateTimestamp: current ? undefined : Math.max(authorization.date_active, authorization.date_created),
    current,
    interactive: !current,
    authorization
  };
}

export function createConnectedBotRow(connectedBot: ConnectedBot.connectedBot): ActiveSessionRow {
  const botId = connectedBot.bot_id as UserId;

  return {
    id: 'business-bot-' + String(botId),
    kind: 'connectedBot',
    peerId: botId.toPeerId(false),
    subtitleLangKey: 'ChatAutomation.Session',
    details: [connectedBot.device, connectedBot.location].filter(Boolean).join(', '),
    dateTimestamp: connectedBot.date,
    current: false,
    interactive: true,
    connectedBot
  };
}

export function createActiveSessionsSnapshot(
  authorizations: Authorization.authorization[],
  connectedBot?: ConnectedBot.connectedBot
): ActiveSessionsSnapshot {
  const currentAuthorization = authorizations.find((authorization) => authorization.pFlags.current);
  const otherAuthorizations = authorizations.filter((authorization) => !authorization.pFlags.current);

  return {
    current: currentAuthorization && createAuthorizationRow(currentAuthorization),
    rows: [
      ...(connectedBot ? [createConnectedBotRow(connectedBot)] : []),
      ...otherAuthorizations.map(createAuthorizationRow)
    ],
    connectedBot
  };
}

export function createWebSessionRow(authorization: WebAuthorization): ActiveWebSessionRow {
  const peerId = (authorization.bot_id as UserId).toPeerId();

  return {
    id: String(authorization.hash),
    kind: 'web',
    hash: authorization.hash,
    peerId,
    subtitle: [authorization.ip, authorization.region].join(' - '),
    details: [authorization.domain, authorization.browser, authorization.platform].filter(Boolean).join(', '),
    dateTimestamp: Math.max(authorization.date_active, authorization.date_created),
    interactive: true,
    disabled: false,
    authorization
  };
}

export function createWebSessionRows(authorizations: WebAuthorization[]) {
  return authorizations.map(createWebSessionRow);
}
