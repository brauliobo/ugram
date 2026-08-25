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
});
