import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
const screens = [
    'TwoFactorVerificationSetTab.vue',
    'TwoFactorVerificationTab.vue',
    'TwoFactorVerificationEnterPasswordTab.vue',
    'TwoFactorVerificationReEnterPasswordTab.vue',
    'TwoFactorVerificationHintTab.vue',
    'TwoFactorVerificationEmailTab.vue',
    'TwoFactorVerificationEmailConfirmationTab.vue'
];
describe('2FA/password Vue migration', () => {
    it('keeps every AppTwoFactorAuth screen in a Pug Vue SFC boundary', () => {
        screens.forEach((screen) => {
            const source = readFileSync(resolve(process.cwd(), 'src/components/vueTabs', screen), 'utf8');
            expect(source, screen).toContain('<script setup lang="ts">');
            expect(source, screen).toContain('<template lang="pug">');
            expect(source, screen).not.toContain('solid-js');
            expect(source, screen).not.toContain('scaffoldSolidJSTab');
        });
    });
});
