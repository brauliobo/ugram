import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const avatarSource = readFileSync(resolve(process.cwd(), 'src/components/avatarNew.js'), 'utf8');
const avatarStyleSource = readFileSync(resolve(process.cwd(), 'src/scss/partials/_avatar.scss'), 'utf8');
const identityStyleSource = readFileSync(resolve(process.cwd(), 'src/scss/partials/_identityGeometry.scss'), 'utf8');
const tokensSource = readFileSync(resolve(process.cwd(), 'src/scss/components/_tokens.scss'), 'utf8');
describe('avatar rendering surface', () => {
    it('covers image avatars inside their circular bounds', () => {
        expect(avatarStyleSource).toContain('width: 100% !important;');
        expect(avatarStyleSource).toContain('height: 100% !important;');
        expect(avatarStyleSource).toContain('object-fit: cover;');
        expect(avatarStyleSource).toContain('border-radius: inherit !important;');
    });
    it('centers generated initials without changing special icon geometry', () => {
        expect(avatarSource).toContain('className = \'avatar-abbreviation identity-circle__content\'');
        expect(identityStyleSource).toContain('.identity-circle__content');
        expect(identityStyleSource).toContain('align-items: center;');
        expect(identityStyleSource).toContain('justify-content: center;');
        expect(avatarStyleSource).toContain('&-icon {');
        expect(avatarStyleSource).toContain('font-size: calc(var(--ds-text-5xl) / var(--multiplier));');
        expect(tokensSource).toContain('--ds-text-5xl: 2rem;');
    });
    it('centers the Saved Messages icon through the shared identity primitive', () => {
        const savedRule = avatarStyleSource.slice(
            avatarStyleSource.indexOf('&-saved {'),
            avatarStyleSource.indexOf('&-reply_filled {')
        );
        expect(avatarSource).toContain('Icon(icon, \'avatar-icon\', \'identity-circle__content\'');
        expect(identityStyleSource).toContain('transform: translate(-50%, -50%);');
        expect(savedRule).toContain('width: 100%;');
        expect(savedRule).toContain('height: 100%;');
        expect(savedRule).toContain('line-height: 1 !important;');
    });
});
