import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const avatarSource = readFileSync(resolve(process.cwd(), 'src/components/avatarNew.jsx'), 'utf8');
const avatarStyleSource = readFileSync(resolve(process.cwd(), 'src/scss/partials/_avatar.scss'), 'utf8');
describe('avatar rendering surface', () => {
    it('covers image avatars inside their circular bounds', () => {
        expect(avatarStyleSource).toContain('width: 100% !important;');
        expect(avatarStyleSource).toContain('height: 100% !important;');
        expect(avatarStyleSource).toContain('object-fit: cover;');
        expect(avatarStyleSource).toContain('border-radius: inherit !important;');
    });
    it('centers generated initials without changing special icon geometry', () => {
        expect(avatarSource).toContain('class="avatar-abbreviation"');
        expect(avatarStyleSource).toContain('&-abbreviation {');
        expect(avatarStyleSource).toContain('align-items: center;');
        expect(avatarStyleSource).toContain('justify-content: center;');
        expect(avatarStyleSource).toContain('&-icon {');
        expect(avatarStyleSource).toContain('font-size: calc(32px / var(--multiplier));');
    });
    it('centers only the Saved Messages icon across the full avatar', () => {
        const savedRule = avatarStyleSource.slice(
            avatarStyleSource.indexOf('&-saved {'),
            avatarStyleSource.indexOf('&-reply_filled {')
        );
        expect(savedRule).toContain('display: inline-flex;');
        expect(savedRule).toContain('align-items: center;');
        expect(savedRule).toContain('justify-content: center;');
        expect(savedRule).toContain('width: 100%;');
        expect(savedRule).toContain('height: 100%;');
        expect(savedRule).toContain('line-height: 1 !important;');
    });
});
