function parseCommand(text) {
    var _a;
    const match = /^\/([a-z0-9_]+)(?:@([a-z0-9_]+))?(?=\s|$)/i.exec(text.trim());
    if (!match) {
        return;
    }
    return {
        command: match[1].toLowerCase(),
        username: (_a = match[2]) === null || _a === void 0 ? void 0 : _a.toLowerCase()
    };
}
export default function resolveEphemeralCommand(text, candidates) {
    var _a;
    const parsed = parseCommand(text);
    if (!parsed) {
        return { state: 'none' };
    }
    const uniqueCandidates = new Map();
    for (const candidate of candidates) {
        const existing = uniqueCandidates.get(candidate.botId);
        if (existing) {
            const commands = [...(existing.commands || [])];
            for (const command of candidate.commands || []) {
                if (!commands.some((current) => (current.command.toLowerCase() === command.command.toLowerCase() &&
                    !!current.pFlags.ephemeral === !!command.pFlags.ephemeral))) {
                    commands.push(command);
                }
            }
            existing.commands = commands;
            existing.username || (existing.username = candidate.username);
            existing.available = existing.available === true || candidate.available === true ?
                true :
                existing.available === false || candidate.available === false ?
                    false :
                    undefined;
        }
        else {
            uniqueCandidates.set(candidate.botId, Object.assign(Object.assign({}, candidate), { commands: (_a = candidate.commands) === null || _a === void 0 ? void 0 : _a.slice() }));
        }
    }
    const matching = [...uniqueCandidates.values()].filter(({ commands }) => (commands === null || commands === void 0 ? void 0 : commands.some((command) => command.command.toLowerCase() === parsed.command)));
    const matchingEphemeral = matching.filter(({ commands }) => (commands.some((command) => (command.command.toLowerCase() === parsed.command &&
        command.pFlags.ephemeral))));
    if (!matchingEphemeral.length) {
        return { state: 'none' };
    }
    if (parsed.username) {
        const matchingUsername = matching.filter(({ username }) => ((username === null || username === void 0 ? void 0 : username.toLowerCase()) === parsed.username));
        if (matchingUsername.length > 1) {
            return { state: 'ambiguous' };
        }
        const candidate = matchingUsername[0];
        if (candidate) {
            const ephemeral = candidate.commands.some((command) => (command.command.toLowerCase() === parsed.command &&
                command.pFlags.ephemeral));
            if (!ephemeral) {
                return { state: 'none' };
            }
            return candidate.available === false ?
                { state: 'unavailable' } :
                { state: 'resolved', receiverId: candidate.botId };
        }
        return matchingEphemeral.some(({ username }) => !username) ?
            { state: 'unavailable' } :
            { state: 'none' };
    }
    if (matching.length > 1) {
        return { state: 'ambiguous' };
    }
    const candidate = matchingEphemeral[0];
    return candidate.available === false ?
        { state: 'unavailable' } :
        { state: 'resolved', receiverId: candidate.botId };
}
