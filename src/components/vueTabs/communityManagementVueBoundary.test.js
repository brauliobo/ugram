import {readFileSync} from 'node:fs';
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
    expect(source).not.toContain('communityManagementBridge');
    expect(source).not.toContain('props.bridge');
    expect(source).not.toContain('solid-js');
    expect(source).toContain('CommunityAvatarEditor');
    expect(source).toContain('CommunityPeerRow');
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
});
