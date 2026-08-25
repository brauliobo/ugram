import fs from 'node:fs';
import path from 'node:path';

const source = (relativePath) => fs.readFileSync(
  path.join(process.cwd(), relativePath),
  'utf8'
);

describe('conversation user profile dialog Vue boundary', () => {
  const dialogSources = [
    'src/components/autonomousDialogList/userProfilePopup.js',
    'src/components/profile/UserProfileDialog.vue',
    'src/components/profile/userProfileDialogController.js',
    'src/components/profile/userProfileDialogModel.js',
    'src/components/profile/userProfileDialogProduction.js'
  ];

  test('has no Solid renderer or raw API boundary in the dialog path', () => {
    for(const relativePath of dialogSources) {
      const content = source(relativePath);
      for(const forbidden of [
        "from 'solid-js'",
        "from 'solid-js/web'",
        'renderPeerProfile',
        'invokeApi(',
        'invokeApiSingle'
      ]) {
        expect(content, relativePath).not.toContain(forbidden);
      }
    }
  });

  test('mounts one native Vue Pug surface with the native session avatar', () => {
    const popup = source('src/components/autonomousDialogList/userProfilePopup.js');
    const dialog = source('src/components/profile/UserProfileDialog.vue');

    expect(popup).toContain('mountVue');
    expect(popup).toContain('UserProfileDialog');
    expect(popup).toContain("host.dataset.vueMountOwner = 'conversation-user-profile-dialog'");
    expect(dialog).toContain("import SessionAvatar from '@components/vueTabs/SessionAvatar.vue'");
    expect(dialog).toContain('<template lang="pug">');
    expect(dialog).toContain('props.controller.dispose()');
  });

  test('keeps the controller framework neutral and production actions manager-owned', () => {
    const controller = source('src/components/profile/userProfileDialogController.js');
    const production = source('src/components/profile/userProfileDialogProduction.js');

    expect(controller).not.toContain("from 'vue'");
    expect(controller).not.toContain("from 'solid-js'");
    expect(production).toContain('rootScope.managers.appUsersManager.toggleBlock');
    expect(production).toContain('rootScope.managers.appMessagesManager.togglePeerMute');
  });
});
