import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {readFileOrBundle} from '@/tests/helpers/readSourceBundle';

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

describe('sidebar auxiliary Vapor boundary', () => {
  it('keeps both rendered roots on pure Vapor and Pug', () => {
    [
      'src/components/sidebarLeft/BirthdaySuggestion.vue',
      'src/components/sidebarLeft/StackedAvatars.vue',
      'src/components/sidebarLeft/GlobalPostsSearch.vue'
    ].forEach((file) => {
      const source = read(file);
      expect(source).toContain('<script setup vapor>');
      expect(source).toContain('<template lang="pug">');
      expect(source).not.toMatch(/from ['"]solid-js/);
      expect(source).not.toMatch(/createApp|createVaporApp|vaporInteropPlugin/);
    });
  });

  it('has no Solid, JSX, wrapper, or legacy Vue ownership in the production graph', () => {
    const files = [
      'src/components/sidebarLeft/birthdaySuggestions.js',
      'src/components/sidebarLeft/birthdaySuggestionsController.js',
      'src/components/sidebarLeft/globalPostsSearch.js',
      'src/components/sidebarLeft/globalPostsSearchController.js'
    ];
    files.forEach((file) => {
      const source = read(file);
      expect(source).not.toMatch(/from ['"]solid-js|wrapSolidComponent|mountVue\(|createApp|createVaporApp|__awaiter/);
    });
    expect(fs.existsSync(path.join(root, 'src/components/sidebarLeft/birthdaySuggestions.jsx'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'src/components/sidebarLeft/globalPostsSearch.jsx'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'src/components/stackedAvatarsTsx.jsx'))).toBe(false);
  });

  it('routes search-flood requests through the messages manager', () => {
    const controller = read('src/components/sidebarLeft/globalPostsSearchController.js');
    const manager = readFileOrBundle('src/lib/appManagers/appMessagesManager.js', 'src/lib/appManagers/messages');
    expect(controller).toContain('appMessagesManager.checkSearchPostsFlood');
    expect(controller).not.toContain('apiManager.invokeApi');
    expect(manager).toContain('invokeApiSingle(\'channels.checkSearchPostsFlood\'');
  });
});
