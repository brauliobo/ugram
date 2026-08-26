const DEFAULT_CHUNK_SIZE = 64 * 1024;

function createChunkWriter({onChunk = () => undefined, chunkSize = DEFAULT_CHUNK_SIZE} = {}) {
    let buffer = '';
    let count = 0;

    async function flush(force = false) {
        if (!buffer || (!force && buffer.length < chunkSize)) return;
        const chunk = buffer;
        buffer = '';
        await onChunk(chunk);
    }

    return {
        get count() {
            return count;
        },
        async flush() {
            await flush(true);
        },
        async write(value) {
            buffer += value;
            count++;
            await flush();
        }
    };
}

export function escapeHtml(value) {
    return String(value ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

export function createNdjsonWriter(options = {}) {
    const writer = createChunkWriter(options);
    return {
        count: () => writer.count,
        flush: () => writer.flush(),
        write: (record) => writer.write(`${JSON.stringify(record)}\n`)
    };
}

export function createHtmlMessageWriter({title = 'Telegram export', ...options} = {}) {
    const writer = createChunkWriter(options);
    let started = false;
    const start = async() => {
        if (started) return;
        started = true;
        await writer.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body><main>`);
    };
    return {
        count: () => writer.count,
        async finish() {
            await start();
            await writer.write('</main></body></html>');
            await writer.flush();
        },
        flush: () => writer.flush(),
        start,
        async write(message) {
            await start();
            const text = message?.message || message?.text || '';
            await writer.write(`<article class="message"><p>${escapeHtml(text)}</p></article>`);
        }
    };
}
