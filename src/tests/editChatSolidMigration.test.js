import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
const source = readFileSync(resolve(process.cwd(), 'src/components/vueTabs/EditChatTab.vue'), 'utf8');
describe('EditChat Vue migration', () => {
    it('uses a Vue SFC with a Pug template and framework-neutral controller', () => {
        expect(source).toContain('<script setup lang="ts">');
        expect(source).toContain('<template lang="pug">');
        expect(source).toContain('createEditChatController');
    });
    it('keeps the old Solid tab boundary out of the migrated component', () => {
        expect(source).not.toContain('solid-js');
        expect(source).not.toContain('scaffoldSolidJSTab');
    });
});
