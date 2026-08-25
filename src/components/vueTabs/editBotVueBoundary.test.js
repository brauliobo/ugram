import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('Edit Bot Vue boundary', () => {
  it('owns production rendering in Vue and Pug without reverse-Solid or legacy widgets', () => {
    const source = read('./EditBotTab.vue');
    expect(source).toContain('<template lang="pug">');
    expect(source).toContain('EditBotAvatar');
    expect(source).toContain('EditBotCommunitySection');
    expect(source).toContain('EditBotUsernames');
    expect(source).not.toContain('solid-js');
    expect(source).not.toContain('legacyWidgets');
    expect(source).not.toContain('document.createElement');
    expect(source).not.toContain('UsernameInputField');
    expect(source).not.toContain('UsernamesSectionTsx');
  });

  it('uses Vue peer primitives and framework-neutral controller actions', () => {
    expect(read('./EditBotAvatar.vue')).toContain('SessionAvatar');
    expect(read('./EditBotCommunitySection.vue')).toContain('CommunityPeerRow');
    expect(read('./EditBotCommunitySection.vue')).toContain('createEditBotCommunityController');
    expect(read('./EditBotUsernames.vue')).toContain('createEditBotUsernamesController');
    expect(read('./editBotActions.js')).not.toContain('solid-js');
    expect(read('./editBotModel.js')).not.toContain('invokeApi');
  });
});
