import {existsSync, readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const source = readFileSync(resolve(process.cwd(), 'src/components/solidJsTabs/tabs.js'), 'utf8');
const vueSectionSource = readFileSync(resolve(process.cwd(), 'src/components/vueTabs/EditBotCommunitySection.vue'), 'utf8');
const vueSource = readFileSync(resolve(process.cwd(), 'src/components/vueTabs/EditBotTab.vue'), 'utf8');

describe('EditBot Community section', () => {
  it('keeps the registry boundary thin and moves the form to Vue/Pug', () => {
    expect(source).toContain('EditBotTab');
    expect(source).toContain('EditBotTab.vue');
    expect(source).not.toContain('sidebarRight/tabs/editBot');
    expect(vueSource).toContain('<template lang="pug">');
    expect(vueSource).toContain('EditBot.Buttons.Commands');
    expect(vueSource).toContain('EditBotCommunitySection');
    expect(vueSource).toContain('EditBotUsernames');
    expect(vueSource).not.toContain('solid-js');
    expect(vueSource).not.toContain('legacyWidgets');
  });

  it('removes the retired Solid community section and keeps the Vue Vapor section clean', () => {
    expect(existsSync(resolve(process.cwd(), 'src/components/communities/editBotCommunitySection.jsx'))).toBe(false);
    expect(vueSectionSource).toMatch(/^<script setup vapor>/);
    expect(vueSectionSource).toContain('<template lang="pug">');
    expect(vueSectionSource).toContain('CommunityPeerRow');
    expect(vueSectionSource).not.toContain('solid-js');
  });
});
