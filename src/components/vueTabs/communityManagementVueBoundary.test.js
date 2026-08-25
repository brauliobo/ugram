import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('community-management Vue boundary', () => {
  it('renders Add Group without the Solid community bridge', () => {
    const source = read('./AddGroupToCommunityTab.vue');
    expect(source).not.toContain('communityManagementBridge');
    expect(source).not.toContain('props.bridge');
    expect(source).not.toContain('solid-js');
    expect(source).toContain('CommunityAvatar');
    expect(source).toContain('CommunityPeerRow');
  });

  it('renders Create Community without the Solid community bridge', () => {
    const source = read('./CreateCommunityTab.vue');
    const controller = read('./communityCreateModel.js');
    expect(source).not.toContain('communityManagementBridge');
    expect(source).not.toContain('props.bridge');
    expect(source).not.toContain('solid-js');
    expect(source).toContain('CommunityAvatarEditor');
    expect(source).toContain('CommunityPeerRow');
    expect(source).toContain('createCommunityCreateController');
    expect(controller).not.toContain('solid-js');
  });

  it('renders Community Chat Settings without the Solid community bridge', () => {
    const source = read('./CommunityChatSettingsTab.vue');
    expect(source).not.toContain('communityManagementBridge');
    expect(source).not.toContain('props.bridge');
    expect(source).not.toContain('solid-js');
    expect(source).toContain('CommunityPeerRow');
    expect(source).toContain('community-chat-settings-cancel');
  });

  it('renders Edit Community without the Solid community bridge', () => {
    const source = read('./EditCommunityTab.vue');
    expect(source).not.toContain('communityManagementBridge');
    expect(source).not.toContain('props.bridge');
    expect(source).not.toContain('solid-js');
    expect(source).toContain('CommunityAvatarEditor');
    expect(source).toContain('CommunityPeerRow');
    expect(source).toContain('community-edit-description');
  });

  it('renders Add Chat natively in Vue', () => {
    const source = read('./AddChatToCommunityTab.vue');
    expect(source).not.toContain('props.bridge');
    expect(source).not.toContain('solid-js');
    expect(source).not.toContain('AppSelectPeers');
    expect(source).toContain('CommunityPeerRow');
    expect(source).toContain('community-add-chat-search');
  });

  it('renders Pending Requests natively in Vue', () => {
    const source = read('./CommunityPendingRequestsTab.vue');
    const errorAction = read('../communities/communityPendingRequestError.js');
    const legacyCallers = [
      read('../communities/communityPendingRequests.jsx'),
      read('../forumTab/communityChats.jsx')
    ];
    expect(source).not.toContain('props.bridge');
    expect(source).not.toContain('solid-js');
    expect(source).not.toContain("import('@components/communities/communityPendingRequest')");
    expect(source).not.toContain("from '@components/communities/communityPendingRequest'");
    expect(source).toContain("from '@components/communities/communityPendingRequestError'");
    expect(errorAction).not.toContain('solid-js');
    expect(errorAction).not.toContain('communityPendingRequest.jsx');
    for(const legacySource of legacyCallers) {
      expect(legacySource).toContain("from '@components/communities/communityPendingRequestError'");
    }
    expect(source).toContain('CommunityPendingRequestRow');
    expect(source).toContain('Teleport(:to="tab.container")');
  });

  it('removes the final reverse-Solid community bridge from production', () => {
    const tabs = read('../solidJsTabs/tabs.js');
    expect(tabs).not.toContain('communityManagementBridge');
    expect(existsSync(new URL('./communityManagementBridge.jsx', import.meta.url))).toBe(false);
    expect(read('../communities/communityPendingRequestUndo.js')).not.toContain('solid-js');
  });
});
