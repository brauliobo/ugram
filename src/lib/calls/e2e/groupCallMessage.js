const SUPPORTED_ENTITIES = new Set([
    'messageEntityBold',
    'messageEntityItalic',
    'messageEntityUnderline',
    'messageEntityStrike',
    'messageEntitySpoiler',
    'messageEntityCustomEmoji'
]);
const MAX_MESSAGE_LENGTH = 4096;

function normalizeEntity(entity, textLength) {
    if(!entity || !SUPPORTED_ENTITIES.has(entity._)) return;
    const offset = Number(entity.offset);
    const length = Number(entity.length);
    if(!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || offset < 0 || length <= 0 || offset + length > textLength) return;
    const normalized = {
        _: entity._,
        offset,
        length
    };
    if(entity._ === 'messageEntityCustomEmoji') {
        const documentId = entity.document_id;
        if(documentId === undefined || documentId === null || String(documentId) === '') return;
        normalized.document_id = String(documentId);
    }
    return normalized;
}

function normalizeMessage(message) {
    if(typeof message === 'string') message = {text: message};
    if(!message || typeof message.text !== 'string' || !message.text.length || message.text.length > MAX_MESSAGE_LENGTH) return;
    const entities = (Array.isArray(message.entities) ? message.entities : [])
        .map((entity) => normalizeEntity(entity, message.text.length))
        .filter(Boolean);
    return {
        _: 'textWithEntities',
        text: message.text,
        entities
    };
}

// Match tdesktop's groupCallMessage JSON envelope before TdE2E encryption.
export function serializeGroupCallMessage(randomId, message) {
    const normalized = normalizeMessage(message);
    if(!normalized) throw new Error('Group call message must contain valid text');
    const id = String(randomId);
    if(!id || id === '0') throw new Error('Group call message needs a random id');
    const payload = {
        _: 'groupCallMessage',
        random_id: id,
        message: normalized
    };
    return new TextEncoder().encode(JSON.stringify(payload));
}

// Parse only the stable message subset shared by tdesktop and TelegramSwift.
export function deserializeGroupCallMessage(bytes) {
    try {
        const payload = JSON.parse(new TextDecoder().decode(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)));
        if(!payload || payload._ !== 'groupCallMessage') return;
        const randomId = String(payload.random_id || '');
        if(!randomId || randomId === '0') return;
        const message = normalizeMessage(payload.message);
        if(!message) return;
        return {randomId, message};
    }
    catch {
        return;
    }
}
