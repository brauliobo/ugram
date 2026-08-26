import {createHtmlMessageWriter, createNdjsonWriter, escapeHtml} from '@lib/export/exportWriters';

describe('browser export writers', () => {
    it('escapes HTML and emits bounded NDJSON chunks', async() => {
        const chunks = [];
        const writer = createNdjsonWriter({chunkSize: 1, onChunk: (chunk) => chunks.push(chunk)});
        await writer.write({text: '<hello>'});
        await writer.flush();
        expect(writer.count()).toBe(1);
        expect(chunks.join('')).toBe('{"text":"<hello>"}\n');
        expect(escapeHtml('"&<>\'')).toBe('&quot;&amp;&lt;&gt;&#39;');
    });

    it('writes a self-contained message document', async() => {
        const chunks = [];
        const writer = createHtmlMessageWriter({onChunk: (chunk) => chunks.push(chunk), title: 'Export'});
        await writer.write({message: 'Hello <world>'});
        await writer.finish();
        const html = chunks.join('');
        expect(html).toContain('<title>Export</title>');
        expect(html).toContain('Hello &lt;world&gt;');
        expect(html).toMatch(/<\/main><\/body><\/html>$/);
    });
});
