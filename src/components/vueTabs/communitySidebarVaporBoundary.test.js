import {readFileOrBundle} from '@/tests/helpers/readSourceBundle';

function read(path) {
  return readFileOrBundle(`src/${path}`);
}

describe('community and sidebar Vapor routes', () => {
  it('registers migrated community and story routes as pure Vapor', () => {
    const source = read('components/solidJsTabs/tabs.js');
    for(const name of [
      'AppAddGroupToCommunityTab',
      'AppCreateCommunityTab',
      'AppCommunityChatSettingsTab',
      'AppEditCommunityTab',
      'AppAddChatToCommunityTab',
      'AppCommunityPendingRequestsTab',
      'AppMyStoriesTab'
    ]) {
      const start = source.indexOf(`export const ${name}`);
      const end = source.indexOf('});', start);
      expect(start, name).toBeGreaterThanOrEqual(0);
      expect(source.slice(start, end), name).toContain('vapor: true');
    }
  });

  it('keeps the native SFC graph free of legacy renderer ownership', () => {
    const files = [
      'components/vueTabs/AddChatToCommunityTab.vue',
      'components/vueTabs/AddGroupToCommunityTab.vue',
      'components/vueTabs/CommunityChatSettingsTab.vue',
      'components/vueTabs/CommunityPendingRequestsTab.vue',
      'components/vueTabs/CreateCommunityTab.vue',
      'components/vueTabs/EditCommunityTab.vue',
      'components/vueTabs/MyStoriesTab.vue',
      'components/vueTabs/AdminRecentActionsTab.vue',
      'components/vueTabs/ChatAdministratorsTab.vue',
      'components/vueTabs/ChatReactionsTab.vue',
      'components/vueTabs/RemovedUsersTab.vue'
    ];
    for(const file of files) {
      const source = read(file);
      expect(source, file).toMatch(/^<script setup vapor>/);
      expect(source, file).not.toMatch(/solid-js|solid-js\/web|createApp|createVaporApp|vaporInteropPlugin|\bmountVue\s*\(|renderComponent|wrapSolidComponent/);
    }
  });

  it('keeps the admin recent-actions route on the pure Vapor path', () => {
    const source = read('components/vueTabs/chatTopbarNavigation.js');
    const start = source.indexOf('export const AppAdminRecentActionsTab');
    const end = source.indexOf('export const AppEditContactTab', start);
    expect(source.slice(start, end)).toContain('vapor: true');
  });
});
