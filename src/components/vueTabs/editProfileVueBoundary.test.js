import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {readFileOrBundle} from '@/tests/helpers/readSourceBundle';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('Edit Profile Vue boundary', () => {
    it('owns the complete production surface with Vue and Pug', () => {
        const source = read('./EditProfileTab.vue');
        expect(source).toMatch(/<script setup(?: vapor)?>/);
        expect(source).toContain('<template lang="pug">');
        expect(source).toContain('EditProfileAvatar');
        expect(source).toContain('SessionPeerTitle');
        expect(source).toContain('createEditProfileUsernameController');
        expect(source).toContain('createEditProfileUsernamesController');
    });
    it('does not mount Solid or imperative profile widgets', () => {
        const source = read('./EditProfileTab.vue') + read('./EditProfileAvatar.vue');
        expect(source).not.toMatch(/solid-js|\brender\s*\(|AvatarNewTsx|SolidJSHotReloadGuardProvider/);
        expect(source).not.toMatch(/new\s+(AvatarEdit|UsernameInputField|UsernamesSection|PeerTitle)\b/);
        expect(source).not.toMatch(/purchaseUsernameCaption|wrapPeerTitle|legacyWidgets|replaceChildren|\.append\s*\(/);
    });
    it('keeps avatar conversion and username mutations behind neutral actions', () => {
        const avatar = read('./EditProfileAvatar.vue');
        const model = read('./editProfileModel.js');
        const registry = readFileOrBundle('src/components/solidJsTabs/tabs.js');
        expect(avatar).toContain("from '@components/avatarPayload'");
        expect(model).toContain('createEditProfileUsernameController');
        expect(model).toContain('createEditProfileUsernamesController');
        expect(model).not.toMatch(/from ['"]vue['"]|solid-js/);
        expect(registry).toMatch(/AppEditProfileTab[\s\S]*?appUsernamesManager: this\.managers\.appUsernamesManager/);
    });
    it('opens Chat Automation through injected neutral navigation', () => {
        const source = read('./EditProfileTab.vue');
        expect(source).toContain('props.navigation.openChatAutomation');
        expect(source).not.toContain("import('@components/solidJsTabs/tabs')");
        expect(source).not.toContain('props.tab.slider.createTab');
    });
});
