export function createAuthorizationRow(authorization) {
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
export function createConnectedBotRow(connectedBot) {
    const botId = connectedBot.bot_id;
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
export function createActiveSessionsSnapshot(authorizations, connectedBot) {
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
export function createWebSessionRow(authorization) {
    const peerId = authorization.bot_id.toPeerId();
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
export function createWebSessionRows(authorizations) {
    return authorizations.map(createWebSessionRow);
}
