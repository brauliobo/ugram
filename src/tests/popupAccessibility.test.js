import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

describe('popup accessibility contract', () => {
    it('assigns dialog semantics and an accessible close label in the generic popup owner', () => {
        const source = readFileSync(resolve(process.cwd(), 'src/components/popups/index.js'), 'utf8');

        expect(source).toContain("this.element.setAttribute('role', 'dialog')");
        expect(source).toContain("this.element.setAttribute('aria-modal', 'true')");
        expect(source).toContain("this.btnClose.setAttribute('aria-label', i18n('Close').textContent)");
    });
});
