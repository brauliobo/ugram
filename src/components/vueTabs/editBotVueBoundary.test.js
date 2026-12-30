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
    const actionsSource = read('./editBotActions.js');
    expect(read('./EditBotAvatar.vue')).toContain('AvatarPickerButton');
    expect(read('./EditBotCommunitySection.vue')).toContain('CommunityPeerRow');
    expect(read('./EditBotCommunitySection.vue')).toContain('createEditBotCommunityController');
    expect(read('./EditBotUsernames.vue')).toContain('createEditBotUsernamesController');
    expect(actionsSource).not.toContain('solid-js');
    expect(actionsSource).not.toContain('solidJsTabs');
    expect(actionsSource).not.toContain('import(');
    expect(read('./editBotModel.js')).not.toContain('invokeApi');
  });

  it('injects concrete production navigation from the registry scaffold', () => {
    const registrySource = read('../solidJsTabs/tabs.js');
    const registrationSource = registrySource.slice(
      registrySource.indexOf('export const AppEditBotTab'),
      registrySource.indexOf('export const AppEditTopicTab')
    );
    expect(registrationSource).toContain('navigation:');
    expect(registrationSource).toContain('openAddCommunity:');
    expect(registrationSource).toContain('openCommunity:');
  });
});
