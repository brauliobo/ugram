import backend from '@backend';

export function createAuthorizationRow(authorization) {
  const current = backend.model.auth.isCurrentAuthorization(authorization);
  return {
    authorization,
    current,
    dateTimestamp: current ? undefined : Math.max(authorization.date_active, authorization.date_created),
    details: [authorization.device_model, authorization.system_version || authorization.platform].filter(Boolean).join(', '),
    hash: String(authorization.hash),
    id: String(authorization.hash),
    interactive: !current,
    kind: 'authorization',
    subtitle: [authorization.ip, authorization.country].filter(Boolean).join(' - '),
    title: [authorization.app_name, authorization.app_version].join(' ')
  };
}

export function createConnectedBotRow(connectedBot) {
  const botId = connectedBot.bot_id;
  return {
    connectedBot,
    current: false,
    dateTimestamp: connectedBot.date,
    details: [connectedBot.device, connectedBot.location].filter(Boolean).join(', '),
    id: `business-bot-${String(botId)}`,
    interactive: true,
    kind: 'connectedBot',
    peerId: botId.toPeerId(false),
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

export function createWebSessionRow(authorization) {
  return {
    authorization,
    dateTimestamp: Math.max(authorization.date_active, authorization.date_created),
    details: [authorization.domain, authorization.browser, authorization.platform].filter(Boolean).join(', '),
    disabled: false,
    hash: authorization.hash,
    id: String(authorization.hash),
    interactive: true,
    kind: 'web',
    peerId: authorization.bot_id.toPeerId(),
    subtitle: [authorization.ip, authorization.region].join(' - ')
  };
}

export function createWebSessionRows(authorizations) {
  return authorizations.map(createWebSessionRow);
}
