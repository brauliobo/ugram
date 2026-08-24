import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const source = readFileSync(
  resolve(process.cwd(), 'src/components/sidebarRight/tabs/editBot.tsx'),
  'utf8'
);
const sectionSource = readFileSync(
  resolve(
    process.cwd(),
    'src/components/communities/editBotCommunitySection.tsx'
  ),
  'utf8'
);
const vueSource = readFileSync(
  resolve(process.cwd(), 'src/components/vueTabs/EditBotTab.vue'),
  'utf8'
);

describe('EditBot Community section', () => {
  it('keeps the registry boundary thin and moves the form to Vue/Pug', () => {
    expect(source).toContain('mountVue');
    expect(source).toContain('EditBotTab');
    expect(source).not.toContain('<EditBotCommunitySection');
    expect(source).not.toContain('<InputFieldTsx');
    expect(source).not.toContain('<Button.Corner');
    expect(vueSource).toContain('<template lang="pug">');
    expect(vueSource).toContain('EditBot.Buttons.Commands');
    expect(vueSource).toContain('mountCommunity');
    expect(vueSource).toContain('mountUsernameControls');
  });

  it('reuses the shared Community link section', () => {
    expect(sectionSource).toContain('<CommunityLinkSection');
    expect(sectionSource).toContain('useUser(() => botId)');
    expect(sectionSource).not.toContain('document.createElement(');
    expect(sectionSource).not.toContain('render(');
  });
});
